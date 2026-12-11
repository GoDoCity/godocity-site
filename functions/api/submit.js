/**
 * functions/api/submit.js
 * Cloudflare Pages Function — event submissions from src/pages/submit-event.astro.
 *
 * Endpoint : POST /api/submit   (application/x-www-form-urlencoded)
 * Reply    : { ok: true } | { ok: false, error }   (unchanged contract)
 *
 * Retained in public.event_submissions (supabase/public_submissions.sql) with
 * the service-role key, then the desk is notified through Resend. The
 * submission succeeds if either step works; a stored row whose email failed
 * is flagged notify_status = 'failed' for /api/notifications-retry.
 * Shared rules: functions/_lib/submissions.js. Addresses: functions/_lib/notifications.js.
 */

import {
  clean, cleanMultiline, dedupeKeyOf, findDuplicate, ipHashOf, isEmail, isIsoDate, json,
  normalizeUrl, recentCount, retainAndNotify, sameOrigin, tooFast, userAgentOf,
} from "../_lib/submissions.js";

const TABLE = "event_submissions";
const RATE_LIMIT = 10;             // submissions per IP …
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

    // Honeypot / implausibly fast: look accepted, store nothing.
    if (clean(d.get("bot-field"), 200) || tooFast(d.get("startedAt"))) return json({ ok: true });

    const row = {
      market:        "daytona",
      title:         clean(d.get("event-title"), 200),
      start_date:    clean(d.get("event-date"), 10),
      end_date:      clean(d.get("event-end-date"), 10) || null,
      category:      clean(d.get("event-category"), 60) || null,
      venue:         clean(d.get("event-venue"), 200),
      address:       clean(d.get("event-address"), 300) || null,
      event_city:    clean(d.get("event-city"), 100),
      url:           normalizeUrl(d.get("event-url")),
      description:   cleanMultiline(d.get("event-description"), 5000),
      contact_name:  clean(d.get("contact-name"), 120),
      contact_email: clean(d.get("contact-email"), 254).toLowerCase(),
      contact_org:   clean(d.get("contact-org"), 200) || null,
    };

    const problem = validate(row, d.get("event-url"));
    if (problem) return fail(400, problem);

    const ipHash = await ipHashOf(request, env);
    if ((await recentCount(env, TABLE, ipHash, RATE_WINDOW_MS, RATE_LIMIT)) >= RATE_LIMIT) {
      return fail(429, "We've received several submissions from your connection. Please try again later or email daytona@godocity.com.");
    }

    // Only an identical resubmit (every field the same) within 24 h collapses
    // into the stored copy; any edit makes it a new submission.
    const dedupeKey = await dedupeKeyOf("event", ...Object.values(row));
    if (await findDuplicate(env, TABLE, dedupeKey)) return json({ ok: true, duplicate: true });

    const result = await retainAndNotify(env, "event", TABLE, {
      ...row, ip_hash: ipHash, user_agent: userAgentOf(request), dedupe_key: dedupeKey,
    });
    if (!result.stored && !result.notified) {
      return fail(502, "We couldn't save your event just now. Please try again or email daytona@godocity.com.");
    }
    return json({ ok: true });
  } catch (err) {
    console.error("[submit] unexpected:", err?.stack ?? err);
    return fail(500, "Something went wrong on our end. Please try again or email daytona@godocity.com.");
  }
}

function validate(r, rawUrl) {
  if (!r.title) return "Event name is required.";
  if (!isIsoDate(r.start_date)) return "Please choose a valid start date.";
  if (r.end_date && (!isIsoDate(r.end_date) || r.end_date < r.start_date)) return "The end date must be on or after the start date.";
  if (!r.venue) return "Venue is required.";
  if (!r.event_city) return "City is required.";
  if (!r.description) return "A short description is required.";
  if (!r.contact_name) return "Your name is required.";
  if (!isEmail(r.contact_email)) return "Please enter a valid email address.";
  if (clean(rawUrl, 300) && !r.url) return "Please enter a valid website address, or leave it blank.";
  if (/https?:|www\./i.test(`${r.title} ${r.contact_name}`)) return "Links aren't allowed in the event or contact name.";
  return null;
}

function fail(status, error) {
  return json({ ok: false, error }, status);
}
