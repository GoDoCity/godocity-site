/**
 * functions/api/submit-tip.js
 * Cloudflare Pages Function — "Submit a Tip & Story" from src/pages/[city]/connect.astro.
 *
 * Endpoint : POST /api/submit-tip   (application/x-www-form-urlencoded)
 * Fields   : city, tip-name, tip-email, tip-subject, tip-story,
 *            newsletter-optin ("true" | "false"), startedAt, bot-field
 * Reply    : { ok: true } | { ok: false, error }
 *
 * Retained in public.community_tips (supabase/public_submissions.sql), then
 * the desk is notified through Resend; a stored row whose email failed is
 * flagged for /api/notifications-retry. The newsletter opt-in still goes to
 * MailerLite (functions/_lib/mailerlite.js) and never fails the tip; its
 * outcome is kept in newsletter_status.
 */

import { allCitySlugs } from "../../src/lib/cityConfigs.js";
import { subscribeToNewsletter } from "../_lib/mailerlite.js";
import {
  clean, cleanMultiline, dedupeKeyOf, findDuplicate, ipHashOf, isEmail, json,
  recentCount, retainAndNotify, sameOrigin, tooFast, userAgentOf,
} from "../_lib/submissions.js";

const TABLE = "community_tips";
const RATE_LIMIT = 5;              // tips per IP …
const RATE_WINDOW_MS = 60 * 60e3;  // … per hour

export async function onRequestPost({ request, env }) {
  try {
    if (!sameOrigin(request)) return fail(403, "This form can only be sent from the GoDoCity website.");

    let d;
    try {
      d = await request.formData();
    } catch {
      return fail(400, "Please fill in the form and try again.");
    }

    if (clean(d.get("bot-field"), 200) || tooFast(d.get("startedAt"))) return json({ ok: true });

    const city = clean(d.get("city"), 40).toLowerCase();
    const row = {
      city:              allCitySlugs.includes(city) ? city : "daytona",
      name:              clean(d.get("tip-name"), 80),
      email:             clean(d.get("tip-email"), 254).toLowerCase(),
      subject:           clean(d.get("tip-subject"), 120),
      story:             cleanMultiline(d.get("tip-story"), 2000),
      newsletter_opt_in: d.get("newsletter-optin") === "true",
    };

    const problem = validate(row);
    if (problem) return fail(400, problem);

    const ipHash = await ipHashOf(request, env);
    if ((await recentCount(env, TABLE, ipHash, RATE_WINDOW_MS, RATE_LIMIT)) >= RATE_LIMIT) {
      return fail(429, "We've received several tips from your connection. Please try again later or email daytona@godocity.com.");
    }

    // Only an identical resubmit (every field the same) within 24 h collapses.
    const dedupeKey = await dedupeKeyOf("tip", ...Object.values(row));
    if (await findDuplicate(env, TABLE, dedupeKey)) return json({ ok: true, duplicate: true });

    // Newsletter opt-in first so its outcome is stored with the tip.
    let newsletterStatus = "not_requested";
    if (row.newsletter_opt_in) {
      const ml = await subscribeToNewsletter(env, row.email, {
        ip: request.headers.get("cf-connecting-ip") || undefined,
        source: "community-tip-form",
        market: row.city, // the tip's city: its newsletter, or its waitlist before launch
      });
      newsletterStatus = ml.ok ? (ml.status === "waitlisted" ? "waitlisted" : "subscribed") : ml.reason;
      if (!ml.ok) console.warn("[submit-tip] newsletter opt-in not added:", ml.reason);
    }

    const result = await retainAndNotify(env, "tip", TABLE, {
      ...row, newsletter_status: newsletterStatus, ip_hash: ipHash,
      user_agent: userAgentOf(request), dedupe_key: dedupeKey,
    });
    if (!result.stored && !result.notified) {
      return fail(502, "We couldn't send your tip just now. Please try again or email daytona@godocity.com.");
    }
    return json({ ok: true });
  } catch (err) {
    console.error("[submit-tip] unexpected:", err?.stack ?? err);
    return fail(500, "Something went wrong on our end. Please try again or email daytona@godocity.com.");
  }
}

function validate(r) {
  if (!r.name) return "Your name is required.";
  if (!isEmail(r.email)) return "Please enter a valid email address.";
  if (!r.subject) return "A subject is required.";
  if (!r.story) return "Please tell us your tip or story.";
  if (/https?:|www\./i.test(r.name)) return "Links aren't allowed in the name field.";
  return null;
}

function fail(status, error) {
  return json({ ok: false, error }, status);
}
