/**
 * functions/_lib/mailerlite.js — shared MailerLite subscribe helper for
 * Pages Functions (the leading underscore keeps it from becoming a route).
 *
 * Env (Cloudflare Pages → godocity-site → Settings → Variables and Secrets):
 *   MAILERLITE_API_KEY   (secret, required) — same Connect API token the
 *                        godoevents-site newsletter builder uses
 *   MAILERLITE_GROUP_ID  (optional) — overrides the group for sign-ups that
 *                        name no market. Defaults to "GoDoDaytona Subscribers",
 *                        the group the M/W/F edition is scheduled to. The
 *                        other group named just "GoDoDaytona" is empty and
 *                        unused — never point sign-ups at it.
 *   MAILERLITE_WAITLIST_GROUPS (optional) — per-market waitlist groups for
 *                        cities whose newsletter hasn't launched, as
 *                        "asheville=<groupId>,macon=<groupId>". Create one
 *                        group per city in MailerLite first (e.g. "GoDoAsheville
 *                        Waitlist"). A city with neither a newsletter nor a
 *                        waitlist group is refused ("market_unavailable").
 *   MAILERLITE_SIGNUP_FIELDS (optional, "1" to enable) — writes the custom
 *                        fields in SIGNUP_FIELDS when a NEW subscriber is
 *                        created. Create every one as a text field in
 *                        MailerLite BEFORE enabling (docs/signup-tracking.md);
 *                        MailerLite silently ignores fields it doesn't know.
 *
 * What a sign-up may change, and what it never touches:
 *   - A new address is created in the market's group (newsletter or
 *     waitlist), with opted_in_at/optin_ip. If enabled, the first-touch
 *     SIGNUP_FIELDS follow in a second call, made only by the request
 *     MailerLite answered 201 (created). A simultaneous request gets 200 and
 *     writes no fields, so it can't overwrite them. Never written again.
 *   - An existing ACTIVE subscriber is only ADDED to the market's group
 *     (POST /subscribers/{id}/groups/{group}). Other groups, fields, status
 *     and opted_in_at are left as they are, so joining a second market never
 *     overwrites the first.
 *   - Unsubscribed, bounced, junk or unconfirmed subscribers are left exactly
 *     as they are: no write at all. Their consent status is theirs.
 *   - `status` is never sent.
 *
 * The key never reaches the browser: only Functions read it.
 */

import { getCityConfig, getNewsletterGroupId } from "../../src/lib/cityConfigs.js";

export const DEFAULT_GROUP_ID = "204602202213320428"; // GoDoDaytona Subscribers
/** Market slugs and source labels share one format (same as godoevents-site's proxy). */
export const LABEL_RE = /^[a-z0-9-]{1,40}$/;

const API = "https://connect.mailerlite.com/api";
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(raw) {
  const email = String(raw ?? "").trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
}

/**
 * A source label: lowercase letters, digits and hyphens, 1–40 characters.
 * Anything else (spaces, markup, overlong) becomes `fallback`, never a
 * truncated or cleaned-up guess.
 */
export function normalizeSource(raw, fallback = "unknown") {
  const s = String(raw ?? "").trim().toLowerCase();
  return LABEL_RE.test(s) ? s : fallback;
}

/** Every custom field a new sign-up may write; all text. */
export const SIGNUP_FIELDS = [
  "signup_source", "signup_market", "signup_utm_source", "signup_utm_medium",
  "signup_utm_campaign", "signup_utm_content", "signup_landing",
];

/**
 * First-touch attribution from public/js/signup.js → custom fields. The browser
 * can send anything, so only short plain labels and a plain path get through;
 * the rest is dropped (never an email address or free text).
 */
export function attributionFields(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const k of ["source", "medium", "campaign", "content"]) {
    const v = typeof raw[k] === "string" ? raw[k].trim().toLowerCase() : "";
    if (/^[a-z0-9._-]{1,60}$/.test(v)) out[`signup_utm_${k}`] = v;
  }
  const path = typeof raw.landing === "string" ? raw.landing : "";
  if (/^\/[a-z0-9/._-]{0,199}$/i.test(path)) out.signup_landing = path;
  return out;
}

/** "asheville=123,macon=456" → { asheville: "123", macon: "456" } */
export function parseWaitlistGroups(raw) {
  const out = Object.create(null); // no prototype keys ("constructor", …)
  for (const part of String(raw ?? "").split(",")) {
    const [k, v] = part.split("=").map((x) => x?.trim());
    if (k && v && LABEL_RE.test(k.toLowerCase()) && /^\d+$/.test(v)) out[k.toLowerCase()] = v;
  }
  return out;
}

/**
 * Where a sign-up goes: { group, list: "newsletter" | "waitlist" }, or null
 * when the market has neither a newsletter nor a waitlist group.
 */
export function groupFor(env, market) {
  if (!market) return { group: String(env.MAILERLITE_GROUP_ID || DEFAULT_GROUP_ID), list: "newsletter" };
  const live = getNewsletterGroupId(market);
  if (live) return { group: live, list: "newsletter" };
  // Waitlists only for real cities, so a made-up slug can't name a group.
  const isCity = getCityConfig(market)?.slug === market;
  const wait = isCity ? parseWaitlistGroups(env.MAILERLITE_WAITLIST_GROUPS)[market] : undefined;
  return typeof wait === "string" ? { group: wait, list: "waitlist" } : null;
}

/**
 * Add `email` to the market's newsletter (or waitlist) group.
 * Returns { ok: true, status: "created" | "existing" | "waitlisted", list, market } or
 *         { ok: false, reason: "not_configured" | "invalid" | "market_unavailable" | "unsubscribed" | "unconfirmed" | "rejected" | "error", detail? }.
 *   created    — new subscriber, or an existing one newly added to this market
 *   conversion — what to count, or absent when nothing new happened:
 *                "new_subscriber"  first time in the network, newsletter list
 *                "new_market"      existing subscriber joining another market
 *                "waitlist"        joined a market's waitlist
 *   new:true   — the address was not in MailerLite at all (tells a waitlist
 *                sign-up by a newcomer from one by an existing subscriber)
 *   existing   — already in this market's group; nothing changed
 *   waitlisted — added to (or already on) the market's waitlist
 * ok:true means MailerLite reports the subscriber active and in the group.
 * Never throws.
 */
export async function subscribeToNewsletter(env, rawEmail, { ip, source, market, attribution } = {}) {
  const email = normalizeEmail(rawEmail);
  if (!email) return { ok: false, reason: "invalid" };
  const slug = market ? String(market).trim().toLowerCase() : "";
  if (slug && !LABEL_RE.test(slug)) return { ok: false, reason: "market_unavailable" };
  const target = groupFor(env, slug);
  if (!target) return { ok: false, reason: "market_unavailable" };
  if (!env.MAILERLITE_API_KEY) return { ok: false, reason: "not_configured" };
  const label = normalizeSource(source);
  const { group, list } = target;
  const done = (fresh, isNew = false, counts = fresh) => ({
    ok: true,
    ...(isNew ? { new: true } : {}),
    ...(counts ? { conversion: list === "waitlist" ? "waitlist" : isNew ? "new_subscriber" : "new_market" } : {}),
    status: list === "waitlist" ? "waitlisted" : fresh ? "created" : "existing",
    list,
    market: slug || "daytona",
  });
  const call = (path, init = {}) =>
    fetch(`${API}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${env.MAILERLITE_API_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });

  try {
    // 1. Look the address up first, so an existing subscriber is never re-upserted.
    const found = await call(`/subscribers/${encodeURIComponent(email)}`);
    if (found.status === 404) return await create();
    if (!found.ok) {
      console.warn(`[mailerlite] lookup ${found.status} (${label})`);
      return { ok: false, reason: "error", detail: found.status };
    }
    const sub = (await found.json().catch(() => null))?.data;
    if (!sub?.id) return { ok: false, reason: "error", detail: "lookup" };

    // 2. Consent belongs to the subscriber: never touch a non-active one.
    if (sub.status === "unsubscribed") return { ok: false, reason: "unsubscribed" };
    if (sub.status === "unconfirmed") return { ok: false, reason: "unconfirmed" };
    if (sub.status !== "active") return { ok: false, reason: "rejected", detail: sub.status };

    // 3. Active: add this market's group only. Fields and other groups stay.
    if (Array.isArray(sub.groups) && sub.groups.some((g) => String(g.id) === group)) return done(false);
    const add = await call(`/subscribers/${encodeURIComponent(sub.id)}/groups/${encodeURIComponent(group)}`, { method: "POST" });
    if (add.ok) return done(Array.isArray(sub.groups));
    console.warn(`[mailerlite] add to group ${add.status} (${label})`);
    return { ok: false, reason: "error", detail: add.status };
  } catch (err) {
    console.warn("[mailerlite] subscribe failed:", err?.message ?? err);
    return { ok: false, reason: "error" };
  }

  async function create() {
    const body = { email, groups: [group], opted_in_at: mlTimestamp(new Date()) };
    if (ip) body.optin_ip = ip;
    const res = await call(`/subscribers`, { method: "POST", body: JSON.stringify(body) });
    const text = await res.text().catch(() => "");
    if (res.status === 200 || res.status === 201) {
      let sub = null;
      try { sub = JSON.parse(text)?.data ?? null; } catch {}
      const inGroup = !Array.isArray(sub?.groups) || sub.groups.some((g) => String(g.id) === group);
      if (sub?.status === "active" && inGroup) {
        // 200 = a simultaneous request created it first: that one counts and writes the fields.
        const isNew = res.status === 201;
        if (isNew) await saveFirstTouch(sub.id);
        return done(true, isNew, isNew);
      }
      console.warn(`[mailerlite] create ${res.status} but status=${sub?.status} inGroup=${inGroup} (${label})`);
      return { ok: false, reason: sub?.status === "unsubscribed" ? "unsubscribed" : "rejected", detail: res.status };
    }
    console.warn(`[mailerlite] create ${res.status} (${label}):`, text.slice(0, 300));
    // 422 = MailerLite refused the address: previously unsubscribed (it won't
    // re-import those, by design), typo'd domain, role account, etc.
    if (res.status === 422) return { ok: false, reason: /unsubscribed/i.test(text) ? "unsubscribed" : "rejected", detail: 422 };
    return { ok: false, reason: "error", detail: res.status };
  }

  /** Fields only: leaving out groups and status keeps them as they are. A failure never fails the sign-up. */
  async function saveFirstTouch(id) {
    if (env.MAILERLITE_SIGNUP_FIELDS !== "1" || !id) return;
    const body = JSON.stringify({ fields: { ...attributionFields(attribution), signup_source: label, signup_market: slug || "daytona" } });
    let last;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await call(`/subscribers/${encodeURIComponent(id)}`, { method: "PUT", body });
        if (res.ok) return;
        last = res.status;
      } catch (err) {
        last = err?.message ?? err;
      }
    }
    console.warn(`[mailerlite] sign-up source not saved: ${last} (${label})`);
  }
}

/** MailerLite wants "yyyy-MM-dd HH:mm:ss" (UTC). */
function mlTimestamp(d) {
  return d.toISOString().slice(0, 19).replace("T", " ");
}
