/**
 * functions/_lib/submissions.js — shared plumbing for public submission
 * endpoints (advertise-inquiry, submit, submit-tip). The leading underscore
 * keeps this folder from becoming a route.
 *
 * Reliability contract every public form follows:
 *   1. Validate + spam-check (honeypot, minimum fill time, same-origin,
 *      per-IP rate limit, duplicate suppression).
 *   2. Retain the row in Supabase with notify_status = 'pending'.
 *   3. Send the Resend notification; record sent / failed on the row.
 *   4. Succeed if the row was stored OR the email went out. Rows with
 *      notify_status 'failed' (or stuck 'pending') are re-sent by
 *      POST /api/notifications-retry (functions/api/notifications-retry.js).
 *
 * Server-only: reads secrets from `env`; never import from a page.
 */

import { hasServiceRole, sb } from "../../src/lib/server/supabaseRest.js";
import { sendNotification } from "./notifications.js";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const MIN_FILL_MS = 3000;
const DUPLICATE_WINDOW_MS = 24 * 60 * 60e3;

/** Single-line text: control chars stripped, whitespace collapsed, capped. */
export function clean(v, max) {
  return String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

/** Multi-line text: keeps newlines (max one blank line), capped. */
export function cleanMultiline(v, max) {
  return String(v ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);
}

export function isEmail(v) {
  return v.length <= 254 && EMAIL_RE.test(v);
}

/** "acme.com" → "https://acme.com/"; null when empty or not a web URL. */
export function normalizeUrl(raw) {
  let v = clean(raw, 300);
  if (!v) return null;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  try {
    const u = new URL(v);
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.toString() : null;
  } catch {
    return null;
  }
}

export function isIsoDate(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}

export async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Salted hash of the visitor IP — the raw IP is never stored. */
export async function ipHashOf(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  return ip ? sha256(`${ip}|${env.SUPABASE_SERVICE_ROLE_KEY || "godocity"}`) : null;
}

/** Content fingerprint for duplicate suppression (case/space-insensitive). */
export function dedupeKeyOf(...parts) {
  return sha256(parts.map((p) => String(p ?? "").toLowerCase().replace(/\s+/g, " ").trim()).join("|"));
}

export function sameOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin || origin === "null") return true; // some privacy tools strip it
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** True when the hidden startedAt stamp says the form was filled implausibly fast. */
export function tooFast(startedAt) {
  const t = Number(startedAt);
  return Boolean(t) && Date.now() - t < MIN_FILL_MS;
}

export function userAgentOf(request) {
  return clean(request.headers.get("user-agent"), 300) || null;
}

export function canStore(env) {
  return hasServiceRole(env);
}

/** Rows from this IP in the last window (0 on lookup error: never block a real person). */
export async function recentCount(env, table, ipHash, windowMs, limit) {
  if (!ipHash || !canStore(env)) return 0;
  try {
    const since = new Date(Date.now() - windowMs).toISOString();
    const rows = await sb(env, `${table}?select=id&ip_hash=eq.${ipHash}&created_at=gte.${encodeURIComponent(since)}&limit=${limit}`);
    return rows?.length ?? 0;
  } catch (err) {
    console.warn(`[submissions] rate-limit lookup on ${table} failed:`, err?.message ?? err);
    return 0;
  }
}

/**
 * Exact same submission already STORED in the last 24 h? Returns that row or
 * null. The key must cover every field the visitor typed (see callers), so
 * only a true resubmit matches; the earlier row keeps the content and its own
 * notification/retry, so nothing is lost. Lookup errors return null (accept).
 */
export async function findDuplicate(env, table, dedupeKey) {
  if (!dedupeKey || !canStore(env)) return null;
  try {
    const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();
    const rows = await sb(env, `${table}?select=id,notify_status&dedupe_key=eq.${dedupeKey}&created_at=gte.${encodeURIComponent(since)}&limit=1`);
    const dup = rows?.[0] ?? null;
    if (dup) console.log(`[submissions] duplicate of ${table} ${dup.id} accepted without a new row (notify_status=${dup.notify_status})`);
    return dup;
  } catch (err) {
    console.warn(`[submissions] duplicate lookup on ${table} failed:`, err?.message ?? err);
    return null;
  }
}

/** Insert; returns { row } or { row: null, error } when it wasn't retained. */
export async function storeRow(env, table, row) {
  if (!canStore(env)) return { row: null, error: "Supabase is not configured" };
  try {
    const [stored] = await sb(env, table, {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ ...row, notify_status: "pending" }),
    });
    return stored ? { row: stored } : { row: null, error: "insert returned no row" };
  } catch (err) {
    return { row: null, error: String(err?.message ?? err).slice(0, 300) };
  }
}

/** Record a notification attempt on the row. Never throws. */
export async function recordNotify(env, table, row, result) {
  if (!row?.id || !canStore(env)) return;
  try {
    await sb(env, `${table}?id=eq.${encodeURIComponent(row.id)}`, {
      method: "PATCH",
      body: JSON.stringify({
        notify_status: result.ok ? "sent" : "failed",
        notify_error: result.ok ? null : String(result.error || "unknown").slice(0, 500),
        notify_attempts: (row.notify_attempts ?? 0) + 1,
        notify_last_attempt_at: new Date().toISOString(),
        notified_at: result.ok ? new Date().toISOString() : null,
      }),
    });
  } catch (err) {
    console.warn(`[submissions] notify status update on ${table} failed:`, err?.message ?? err);
  }
}

/**
 * Store, then notify, then record. `kind` is a key of NOTIFICATION_KINDS.
 * Returns { stored, notified, row }. A submission counts as delivered when
 * either `stored` or `notified` is true.
 */
export async function retainAndNotify(env, kind, table, record) {
  const { row, error: storeError } = await storeRow(env, table, record);
  // Retention failed → always an operational warning: logged with a fixed
  // "[ops-warning]" tag (filter for it in Pages → Functions logs) AND printed
  // at the top of the notification email, which is then the only copy.
  if (!row) console.error(`[ops-warning] ${kind}: NOT retained in ${table} — ${storeError}`);
  const mail = await sendNotification(env, kind, row ?? record, row ? {} : { retentionError: storeError });
  await recordNotify(env, table, row, mail);
  if (!row && !mail.ok) {
    console.error(`[ops-warning] LOST ${kind}: not retained and not emailed — ${mail.error}`);
  } else if (!mail.ok) {
    console.error(`[submissions] ${kind} ${row.id} stored; notification failed (queued for retry): ${mail.error}`);
  }
  return { stored: Boolean(row), notified: mail.ok, row };
}

export function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
