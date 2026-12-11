/**
 * functions/api/notifications-retry.js
 * Admin-only recovery for public-form notifications. No dashboard: call it
 * with curl (commands in supabase/SUBMISSIONS.md).
 *
 * Auth : Authorization: Bearer <ADMIN_TOKEN>   (same secret as the Vibe admin)
 *
 * GET  /api/notifications-retry
 *      → configuration check (sender/recipient per form, whether the Resend
 *        key and Supabase are set; never the secret values) and, per table,
 *        how many rows are waiting for a retry or need manual review.
 *        Recipients are listed per market (they're routing config, not secrets).
 *
 * Output never contains secrets or submission content: counts, row ids,
 * addresses from config, and error text with any email address masked.
 *
 * POST /api/notifications-retry[?kind=advertise|event|tip|vibe][&limit=25][&dry=1]
 *      → re-sends notifications for rows with notify_status 'failed', or
 *        'pending' for more than 10 minutes (the request died mid-way), up to
 *        MAX_ATTEMPTS tries each. dry=1 lists what would be sent.
 *        Rows that reach MAX_ATTEMPTS stay 'failed' for manual review.
 */

import { checkAdminAuth, hasServiceRole, jsonResponse, sb } from "../../src/lib/server/supabaseRest.js";
import { AD_PROGRAMS } from "../../src/lib/advertiseConfig.js";
import { allCitySlugs } from "../../src/lib/cityConfigs.js";
import { NOTIFICATION_KINDS, addressesFor, sendNotification } from "../_lib/notifications.js";
import { recordNotify } from "../_lib/submissions.js";

export const MAX_ATTEMPTS = 5;
const STUCK_PENDING_MS = 10 * 60e3;

/** Error text for the response: emails masked, length capped. */
function safeError(e) {
  return String(e?.message ?? e ?? "").replace(/[^\s@"'<>(),;:]+@[^\s@"'<>(),;:]+/g, "[email]").slice(0, 200);
}

/** Vibe posts only need a desk email while they are still awaiting moderation. */
const EXTRA_FILTER = { vibe: "&status=eq.pending" };

function retryablePath(kind, limit, select = "*") {
  const { table } = NOTIFICATION_KINDS[kind];
  const stuck = new Date(Date.now() - STUCK_PENDING_MS).toISOString();
  const or = encodeURIComponent(`(notify_status.eq.failed,and(notify_status.eq.pending,created_at.lt.${stuck}))`);
  return `${table}?select=${select}&or=${or}&notify_attempts=lt.${MAX_ATTEMPTS}${EXTRA_FILTER[kind] || ""}&order=created_at.asc&limit=${limit}`;
}

export async function onRequestGet({ request, env }) {
  const denied = checkAdminAuth(request, env);
  if (denied) return denied;

  const forms = {};
  for (const kind of Object.keys(NOTIFICATION_KINDS)) {
    const { table } = NOTIFICATION_KINDS[kind];
    const markets = kind === "advertise" ? Object.keys(AD_PROGRAMS) : allCitySlugs;
    const entry = { table, from: addressesFor(env, kind, markets[0]).from, to: {} };
    for (const m of markets) entry.to[m] = addressesFor(env, kind, m).to;
    try {
      entry.awaitingRetry = (await sb(env, retryablePath(kind, 500, "id")))?.length ?? 0;
      entry.needsReview = (await sb(env, `${table}?select=id&notify_status=eq.failed&notify_attempts=gte.${MAX_ATTEMPTS}${EXTRA_FILTER[kind] || ""}&limit=500`))?.length ?? 0;
    } catch (err) {
      entry.error = safeError(err);
    }
    forms[kind] = entry;
  }
  return jsonResponse({
    ok: true,
    resendKeySet: Boolean(env.RESEND_API_KEY),
    supabaseConfigured: hasServiceRole(env),
    maxAttempts: MAX_ATTEMPTS,
    forms,
  });
}

export async function onRequestPost({ request, env }) {
  const denied = checkAdminAuth(request, env);
  if (denied) return denied;

  const url = new URL(request.url);
  const only = url.searchParams.get("kind");
  const dry = url.searchParams.get("dry") === "1";
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 25, 1), 100);
  if (only && !NOTIFICATION_KINDS[only]) return jsonResponse({ ok: false, error: "Unknown kind." }, 400);
  if (!dry && !env.RESEND_API_KEY) return jsonResponse({ ok: false, error: "RESEND_API_KEY is not set." }, 503);

  const results = {};
  for (const kind of only ? [only] : Object.keys(NOTIFICATION_KINDS)) {
    const { table } = NOTIFICATION_KINDS[kind];
    const r = (results[kind] = { found: 0, sent: 0, failed: 0, ids: [] });
    let rows;
    try {
      rows = (await sb(env, retryablePath(kind, limit))) ?? [];
    } catch (err) {
      r.error = safeError(err);
      continue;
    }
    r.found = rows.length;
    for (const row of rows) {
      r.ids.push(row.id);
      if (dry) continue;
      const mail = await sendNotification(env, kind, row);
      await recordNotify(env, table, row, mail);
      if (mail.ok) r.sent++;
      else {
        r.failed++;
        r.lastError = safeError(mail.error);
      }
    }
  }
  return jsonResponse({ ok: true, dry, results });
}
