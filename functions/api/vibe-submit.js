/**
 * functions/api/vibe-submit.js
 * Cloudflare Pages Function — accepts Vibe Board submissions from the modal on
 * src/pages/[city]/vibe/index.astro.
 *
 * Endpoint : POST /api/vibe-submit   (JSON)
 *   { city, first_name, last_name, email, category, message,
 *     "bot-field" }
 *
 * Every submitter is added to the newsletter list: the modal's fine print
 * tells them so ("…and to receive the weekly GoDo<City> newsletter"), so
 * newsletter_opt_in is always stored as true to record that sign-up.
 *
 * Every row is inserted as status = 'pending' with the service-role key; the
 * public anon key cannot insert, so this is the only way in. Editors approve
 * from /daytona/vibe-check/admin/ (functions/api/vibe-posts-admin.js).
 *
 * Optional side effects (no-op when the env vars are missing):
 *   MAILERLITE_API_KEY (+ optional MAILERLITE_GROUP_ID) → subscribe Daytona submitters
 *   RESEND_API_KEY                           → notify the desk of a new post
 *     (addresses: NOTIFY_FROM, VIBE_NOTIFY_TO — see functions/_lib/notifications.js).
 *     The outcome is recorded in vibe_posts.notify_status when those columns
 *     exist (supabase/public_submissions.sql); failures are re-sent by
 *     /api/notifications-retry. Moderation is unaffected either way.
 *
 * Pages env: SUPABASE_SERVICE_ROLE_KEY (secret), PUBLIC_SUPABASE_URL.
 */
import { allCitySlugs } from "../../src/lib/cityConfigs.js";
import { VIBE_LIMITS, vibeCategory } from "../../src/lib/vibeBoard.js";
import { subscribeToNewsletter } from "../_lib/mailerlite.js";
import { hasServiceRole, jsonResponse, sb } from "../../src/lib/server/supabaseRest.js";
import { sendNotification } from "../_lib/notifications.js";
import { dedupeKeyOf, findDuplicate, ipHashOf, recentCount, recordNotify } from "../_lib/submissions.js";

const RATE_LIMIT = 5;              // posts per IP …
const RATE_WINDOW_MS = 60 * 60e3;  // … per hour

export async function onRequestPost({ request, env }) {
  let d;
  try {
    d = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "Body must be JSON." }, 400);
  }

  /* Honeypot — silent accept so bots think they succeeded */
  if (d["bot-field"]) return jsonResponse({ ok: true });

  const post = {
    city:              clean(d.city).toLowerCase(),
    first_name:        clean(d.first_name),
    last_name:         clean(d.last_name),
    email:             clean(d.email).toLowerCase(),
    category:          clean(d.category),
    message:           String(d.message ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
    newsletter_opt_in: true,  // disclosed in the modal fine print — see header
  };

  const problem = validate(post);
  if (problem) return jsonResponse({ ok: false, error: problem }, 400);

  if (!hasServiceRole(env)) {
    console.error("[vibe-submit] SUPABASE_SERVICE_ROLE_KEY / SUPABASE_URL not configured");
    return jsonResponse({ ok: false, error: "Submissions are temporarily unavailable." }, 503);
  }

  // Rate limit + duplicate check (ip_hash / dedupe_key columns from
  // supabase/public_submissions.sql §D). Both fail open if the lookup errors.
  const ipHash = await ipHashOf(request, env);
  if ((await recentCount(env, "vibe_posts", ipHash, RATE_WINDOW_MS, RATE_LIMIT)) >= RATE_LIMIT) {
    return jsonResponse({ ok: false, error: "You've shared several vibes in the last hour. Please try again a little later." }, 429);
  }
  // Only an exact resubmission of the same post within 24 h is collapsed; the
  // first copy is already stored, queued for moderation and signed up.
  const dedupeKey = await dedupeKeyOf("vibe", post.city, post.first_name, post.last_name, post.email, post.category, post.message);
  if (await findDuplicate(env, "vibe_posts", dedupeKey)) return jsonResponse({ ok: true, duplicate: true });

  let stored;
  try {
    stored = await insertPost(env, { ...post, ip_hash: ipHash, dedupe_key: dedupeKey });
  } catch (err) {
    console.error("[vibe-submit] insert failed:", err?.message ?? err);
    return jsonResponse({ ok: false, error: "Couldn't save your post — please try again." }, 502);
  }

  // Side effects never fail the submission.
  await Promise.allSettled([
    subscribe(env, post.city, post.email, request.headers.get("cf-connecting-ip") || undefined),
    notifyDesk(env, { ...post, ...stored }),
  ]);

  return jsonResponse({ ok: true });
}

/* Insert; if the §D columns aren't there yet, insert the original row so a
   missed migration never blocks a post. */
async function insertPost(env, row) {
  const write = (body) =>
    sb(env, "vibe_posts", { method: "POST", headers: { Prefer: "return=representation" }, body: JSON.stringify(body) });
  try {
    return (await write(row))[0];
  } catch (err) {
    if (!/ip_hash|dedupe_key/.test(String(err?.message))) throw err;
    console.error("[ops-warning] vibe_posts is missing ip_hash/dedupe_key — run supabase/public_submissions.sql §D");
    const { ip_hash, dedupe_key, ...original } = row;
    return (await write(original))[0];
  }
}

function clean(v) {
  return String(v ?? "").replace(/\s+/g, " ").trim();
}

function validate(p) {
  if (!allCitySlugs.includes(p.city)) return "Unknown city.";
  if (!p.first_name || !p.last_name) return "Please enter your first and last name.";
  if (p.first_name.length > VIBE_LIMITS.name || p.last_name.length > VIBE_LIMITS.name) return "Name is too long.";
  if (p.email.length > VIBE_LIMITS.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) return "Please enter a valid email address.";
  if (!vibeCategory(p.category)) return "Please choose a category.";
  if (p.message.length < VIBE_LIMITS.messageMin) return `Your message needs at least ${VIBE_LIMITS.messageMin} characters.`;
  if (p.message.length > VIBE_LIMITS.messageMax) return `Please keep your message under ${VIBE_LIMITS.messageMax} characters.`;
  return null;
}

async function subscribe(env, city, email, ip) {
  // The post's city: its newsletter if launched, else that city's waitlist.
  // (A city with neither is refused by the helper and only logged here.)
  const ml = await subscribeToNewsletter(env, email, { ip, source: "vibe-board", market: city });
  if (!ml.ok) console.warn("[vibe-submit] Newsletter sign-up not added:", ml.reason);
}

async function notifyDesk(env, row) {
  const mail = await sendNotification(env, "vibe", row);
  if (!mail.ok) console.warn("[vibe-submit] desk notification not sent:", mail.error);
  // Record the outcome; a no-op (logged) until the notify_* columns exist.
  await recordNotify(env, "vibe_posts", row, mail);
}
