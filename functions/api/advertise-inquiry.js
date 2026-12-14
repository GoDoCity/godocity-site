/**
 * functions/api/advertise-inquiry.js
 * Cloudflare Pages Function — advertising / Founding Partner inquiries from
 * src/pages/<market>/advertise/index.astro (replaces the old Netlify form,
 * which Cloudflare Pages answered with 405).
 *
 * Endpoint : POST /api/advertise-inquiry
 *   Body   : multipart/form-data or application/x-www-form-urlencoded
 *   Reply  : JSON when the request sends `Accept: application/json` (the page
 *            script does); otherwise a 303 redirect, so the form also works
 *            with JavaScript off:
 *              success → /<market>/advertise/thanks/
 *              failure → /<market>/advertise/?inquiry=<code>#contact
 *
 * Retained in public.advertise_inquiries (supabase/public_submissions.sql),
 * then emailed to ADVERTISE_INQUIRY_TO (default sales@godocity.com) via
 * Resend with reply-to = the lead. Succeeds if either step works; a stored
 * row whose email failed is flagged for /api/notifications-retry.
 * Shared rules: functions/_lib/submissions.js. Addresses: functions/_lib/notifications.js.
 */

import { AD_PROGRAMS, getAdProgram } from "../../src/lib/advertiseConfig.js";
import { INQUIRY_MESSAGES as MESSAGES } from "../../src/lib/advertiseInquiry.js";
import {
  clean, dedupeKeyOf, findDuplicate, ipHashOf, isEmail, json, normalizeUrl,
  recentCount, retainAndNotify, sameOrigin, tooFast, userAgentOf,
} from "../_lib/submissions.js";

const TABLE = "advertise_inquiries";
const BUDGETS = new Set(["under-500", "500-1500", "1500-3000", "3000-plus", "custom"]);
const INTERESTS = new Set(["newsletter", "branded-content", "social", "events", "founding-partner"]);
const RATE_LIMIT = 5;              // inquiries per IP …
const RATE_WINDOW_MS = 60 * 60e3;  // … per hour

export async function onRequestPost({ request, env }) {
  const wantsJson = (request.headers.get("Accept") || "").includes("application/json");
  let market = "daytona";

  const reply = (status, code) => {
    const ok = status < 400;
    if (wantsJson) {
      return json({ ok, code, ...(ok ? { redirect: thanksUrl(market) } : { error: MESSAGES[code] || MESSAGES.server }) }, status);
    }
    const to = ok ? thanksUrl(market) : `/${market}/advertise/?inquiry=${code}#contact`;
    return new Response(null, { status: 303, headers: { Location: to, "Cache-Control": "no-store" } });
  };

  try {
    if (!sameOrigin(request)) return reply(403, "forbidden");

    let form;
    try {
      form = await request.formData();
    } catch {
      return reply(400, "invalid");
    }

    const m = clean(form.get("market"), 40).toLowerCase();
    if (m && AD_PROGRAMS[m]) market = m;
    const program = getAdProgram(market);

    // Honeypot / too-fast fill: answer as if accepted so bots learn nothing.
    if (clean(form.get("bot-field"), 200) || tooFast(form.get("startedAt"))) return reply(200, "ok");

    const lead = {
      market,
      full_name:     clean(form.get("fullName"), 100),
      business_name: clean(form.get("businessName"), 120),
      email:         clean(form.get("email"), 254).toLowerCase(),
      website:       normalizeUrl(form.get("website")),
      budget:        clean(form.get("budget"), 20) || null,
      interests:     [...new Set(form.getAll("interest").map((v) => clean(v, 40)))].filter(Boolean),
      founding_tier: clean(form.get("foundingPartnerTier"), 40) || null,
    };

    const problem = validate(lead, form.get("website"), program);
    if (problem) return reply(400, problem);
    if (lead.founding_tier && !lead.interests.includes("founding-partner")) lead.interests.push("founding-partner");

    const ipHash = await ipHashOf(request, env);
    if ((await recentCount(env, TABLE, ipHash, RATE_WINDOW_MS, RATE_LIMIT)) >= RATE_LIMIT) {
      return reply(429, "rate_limited");
    }

    // Only an identical resubmit (every field the same) within 24 h collapses.
    const dedupeKey = await dedupeKeyOf("advertise", ...Object.values(lead).map((v) => (Array.isArray(v) ? [...v].sort().join(",") : v)));
    if (await findDuplicate(env, TABLE, dedupeKey)) return reply(200, "ok");

    const result = await retainAndNotify(env, "advertise", TABLE, {
      ...lead, ip_hash: ipHash, user_agent: userAgentOf(request), dedupe_key: dedupeKey,
    });
    return result.stored || result.notified ? reply(200, "ok") : reply(502, "delivery_failed");
  } catch (err) {
    console.error("[advertise-inquiry] unexpected:", err?.stack ?? err);
    return reply(500, "server");
  }
}

/* Anything but POST (e.g. someone opening the URL) → back to the page. */
export function onRequest() {
  return new Response(null, { status: 303, headers: { Location: "/daytona/advertise/#contact" } });
}

function validate(lead, rawWebsite, program) {
  if (!lead.full_name) return "name";
  if (!lead.business_name) return "business";
  if (!isEmail(lead.email)) return "email";
  if (clean(rawWebsite, 300) && !lead.website) return "website";
  if (/https?:|www\.|<|>/i.test(`${lead.full_name} ${lead.business_name}`)) return "spam";
  if (lead.budget && !BUDGETS.has(lead.budget)) return "budget";
  if (lead.interests.some((i) => !INTERESTS.has(i))) return "interest";
  if (lead.founding_tier) {
    const tiers = program?.foundingPartners?.tiers ?? [];
    if (!tiers.some((t) => t.id === lead.founding_tier)) return "tier";
  }
  return null;
}

function thanksUrl(market) {
  return `/${market}/advertise/thanks/`;
}
