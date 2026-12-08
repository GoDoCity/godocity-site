/**
 * functions/_lib/mailerlite.js — shared MailerLite subscribe helper for
 * Pages Functions (the leading underscore keeps it from becoming a route).
 *
 * Env (Cloudflare Pages → godocity-site → Settings → Variables and Secrets):
 *   MAILERLITE_API_KEY   (secret, required) — same Connect API token the
 *                        godoevents-site newsletter builder uses
 *   MAILERLITE_GROUP_ID  (optional) — defaults to "GoDoDaytona Subscribers",
 *                        the group the M/W/F edition is scheduled to. The
 *                        other group named just "GoDoDaytona" is empty and
 *                        unused — never point sign-ups at it.
 *
 * The key never reaches the browser: only Functions read it.
 */

export const DEFAULT_GROUP_ID = "204602202213320428"; // GoDoDaytona Subscribers

const API = "https://connect.mailerlite.com/api";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw) {
  const email = String(raw ?? "").trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

/**
 * Upsert `email` into the newsletter group.
 * Returns { ok: true, status: "created" | "existing" } or
 *         { ok: false, reason: "not_configured" | "invalid" | "rejected" | "error", detail? }.
 * Never throws.
 */
export async function subscribeToNewsletter(env, rawEmail, { ip, source } = {}) {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, reason: "invalid" };
  if (!env.MAILERLITE_API_KEY) return { ok: false, reason: "not_configured" };

  const body = {
    email,
    groups: [env.MAILERLITE_GROUP_ID || DEFAULT_GROUP_ID],
    opted_in_at: mlTimestamp(new Date()),
  };
  if (ip) body.optin_ip = ip;

  try {
    const res = await fetch(`${API}/subscribers`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.MAILERLITE_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });
    if (res.status === 201) return { ok: true, status: "created" };
    if (res.status === 200) return { ok: true, status: "existing" };
    const text = await res.text().catch(() => "");
    console.warn(`[mailerlite] subscribe ${res.status} (${source ?? "unknown"}):`, text.slice(0, 300));
    // 422 = MailerLite refused the address (typo'd domain, role account, etc.)
    return { ok: false, reason: res.status === 422 ? "rejected" : "error", detail: res.status };
  } catch (err) {
    console.warn("[mailerlite] subscribe failed:", err?.message ?? err);
    return { ok: false, reason: "error" };
  }
}

/** MailerLite wants "yyyy-MM-dd HH:mm:ss" (UTC). */
function mlTimestamp(d) {
  return d.toISOString().slice(0, 19).replace("T", " ");
}
