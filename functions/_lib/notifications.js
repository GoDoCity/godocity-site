/**
 * functions/_lib/notifications.js — Resend notifications for every public
 * form, built from the STORED row so a retry sends exactly what the first
 * attempt would have.
 *
 * Addresses (Cloudflare Pages env; all optional except RESEND_API_KEY):
 *   RESEND_API_KEY          secret — required to send anything
 *   NOTIFY_FROM             sender for all forms   (default "GoDoCity <notifications@godocity.com>")
 *   ADVERTISE_INQUIRY_FROM  sender override, advertising only
 *   ADVERTISE_INQUIRY_TO    advertising inquiries
 *   EVENTS_NOTIFY_TO        event submissions
 *   TIPS_NOTIFY_TO          community tips
 *   VIBE_NOTIFY_TO          Vibe Board posts
 *   NOTIFY_TO               fallback for events / tips / Vibe Board
 *
 * Recipients are resolved PER MARKET (the row's market / city slug), first hit wins:
 *   1. <VAR>_<MARKET>        e.g. EVENTS_NOTIFY_TO_ASHEVILLE, NOTIFY_TO_ASHEVILLE
 *   2. <VAR>                 e.g. EVENTS_NOTIFY_TO, then NOTIFY_TO
 *   3. market config         advertising → AD_PROGRAMS[m].salesEmail;
 *                            others → CITY_CONFIGS[m].contactEmail
 *   4. built-in default      sales@godocity.com / daytona@godocity.com
 * A new market therefore needs only its config entry (or one env var).
 *
 * Every sender must be on a domain verified in Resend (godocity.com). The
 * godocity.com recipients are Cloudflare Email Routing addresses that forward
 * to the owner's inbox.
 */

import { getAdProgram } from "../../src/lib/advertiseConfig.js";
import { getDisplayName, CITY_CONFIGS } from "../../src/lib/cityConfigs.js";
import { vibeCategory } from "../../src/lib/vibeBoard.js";

export const DEFAULT_FROM = "GoDoCity <notifications@godocity.com>";
const DESK = "daytona@godocity.com";
const SITE = "https://godocity-site.pages.dev";

const BUDGET_LABELS = {
  "under-500": "Under $500 / month",
  "500-1500": "$500 – $1,500 / month",
  "1500-3000": "$1,500 – $3,000 / month",
  "3000-plus": "$3,000+ / month",
  custom: "Custom — let's talk",
};

/** Env var for this market first (EVENTS_NOTIFY_TO_ASHEVILLE), then the generic one. */
function envFor(env, name, market) {
  const m = String(market || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return (m && env[`${name}_${m}`]) || env[name] || null;
}

function deskTo(env, name, market) {
  return envFor(env, name, market) || envFor(env, "NOTIFY_TO", market) || CITY_CONFIGS[market]?.contactEmail || DESK;
}

/** Per form: table, market of a row, recipient resolution and the email built from a row. */
export const NOTIFICATION_KINDS = {
  advertise: {
    table: "advertise_inquiries",
    market: (r) => r?.market,
    from: (env) => env.ADVERTISE_INQUIRY_FROM || env.NOTIFY_FROM || "GoDoCity Advertising <advertising@godocity.com>",
    to: (env, r) => envFor(env, "ADVERTISE_INQUIRY_TO", r?.market) || getAdProgram(r?.market)?.salesEmail || "sales@godocity.com",
    build(r) {
      const tier = getAdProgram(r.market)?.foundingPartners?.tiers.find((t) => t.id === r.founding_tier);
      return {
        replyTo: r.email,
        subject: tier ? `Founding Partner inquiry (${tier.name}): ${r.business_name}` : `Advertising inquiry: ${r.business_name}`,
        heading: tier ? "New Founding Partner inquiry" : "New advertising inquiry",
        fields: [
          ["Market", getAdProgram(r.market)?.brandName || r.market],
          ["Name", r.full_name],
          ["Business", r.business_name],
          ["Email", r.email],
          ["Website", r.website],
          ["Budget", BUDGET_LABELS[r.budget]],
          ["Interests", (r.interests || []).join(", ")],
          ["Founding Partner tier", tier ? `${tier.name} — $${tier.price}/month` : null],
        ],
      };
    },
  },

  event: {
    table: "event_submissions",
    market: (r) => r?.market,
    from: (env) => env.NOTIFY_FROM || DEFAULT_FROM,
    to: (env, r) => deskTo(env, "EVENTS_NOTIFY_TO", r?.market),
    build(r) {
      return {
        replyTo: r.contact_email,
        subject: `New event submission: ${r.title}`,
        heading: "New event submission",
        fields: [
          ["Event", r.title],
          ["Date", r.start_date],
          ["End date", r.end_date],
          ["Category", r.category],
          ["Venue", r.venue],
          ["Address", r.address],
          ["City", r.event_city],
          ["Website", r.url],
          ["Description", r.description],
          ["Contact", r.contact_name],
          ["Email", r.contact_email],
          ["Organization", r.contact_org],
        ],
      };
    },
  },

  tip: {
    table: "community_tips",
    market: (r) => r?.city,
    from: (env) => env.NOTIFY_FROM || DEFAULT_FROM,
    to: (env, r) => deskTo(env, "TIPS_NOTIFY_TO", r?.city),
    build(r) {
      return {
        replyTo: r.email,
        subject: `New community tip (${cityName(r.city)}): ${r.subject}`,
        heading: "New community tip",
        fields: [
          ["City", cityName(r.city)],
          ["Subject", r.subject],
          ["From", r.name],
          ["Email", r.email],
          ["Newsletter", r.newsletter_opt_in ? "Yes — opted in" : "No"],
          ["Tip", r.story],
        ],
      };
    },
  },

  vibe: {
    table: "vibe_posts",
    market: (r) => r?.city,
    from: (env) => env.NOTIFY_FROM || DEFAULT_FROM,
    to: (env, r) => deskTo(env, "VIBE_NOTIFY_TO", r?.city),
    build(r) {
      return {
        replyTo: null, // the submitter didn't ask to be contacted
        subject: `New Vibe Board post awaiting review (${cityName(r.city)})`,
        heading: "New Vibe Board post awaiting review",
        fields: [
          ["City", cityName(r.city)],
          ["Name", `${r.first_name ?? ""} ${r.last_name ?? ""}`.trim()],
          ["Category", vibeCategory(r.category)?.label || r.category],
          ["Message", r.message],
        ],
        footer: `Review it in the Vibe admin: ${SITE}/daytona/vibe-check/admin/ → Vibe Board.`,
      };
    },
  },
};

/** Sender/recipient for a kind in one market — for the admin config check. */
export function addressesFor(env, kind, market) {
  const k = NOTIFICATION_KINDS[kind];
  const row = { market, city: market };
  return { from: k.from(env), to: k.to(env, row) };
}

/**
 * Send the notification for one row. Returns { ok, error? }. Never throws.
 * `retentionError` set → the row was NOT saved: the email says so at the top
 * and is the only copy of the submission.
 */
export async function sendNotification(env, kind, row, { retentionError } = {}) {
  const k = NOTIFICATION_KINDS[kind];
  if (!k) return { ok: false, error: `unknown kind ${kind}` };
  if (!env.RESEND_API_KEY) return { ok: false, error: "RESEND_API_KEY not set" };

  const mail = k.build(row);
  const fields = mail.fields.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "");
  if (row.id) fields.push(["Reference", `${k.table} ${row.id}`]);
  const footer = mail.footer || (mail.replyTo ? "Reply to this email to answer the sender directly." : "");
  const warning = retentionError
    ? `NOT SAVED to the database (${retentionError}). This email is the only copy — keep it, and check Supabase / Pages logs for [ops-warning].`
    : null;
  const subject = `${warning ? "[NOT SAVED] " : ""}${mail.subject}`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        // One key per attempt: Resend drops a repeat of the same key for 24 h,
        // so two overlapping retries of the same attempt can't double-send.
        ...(row.id ? { "Idempotency-Key": `${k.table}-${row.id}-${row.notify_attempts ?? 0}` } : {}),
      },
      body: JSON.stringify({
        from: k.from(env),
        to: [k.to(env, row)],
        ...(mail.replyTo ? { reply_to: mail.replyTo } : {}),
        subject: subject.slice(0, 200),
        html: html(mail.heading, fields, footer, warning),
        text: (warning ? `⚠ ${warning}\n\n` : "") + fields.map(([a, b]) => `${a}: ${b}`).join("\n") + (footer ? `\n\n${footer}` : ""),
      }),
    });
    if (res.ok) return { ok: true };
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    return { ok: false, error: `Resend ${res.status}: ${detail}` };
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err).slice(0, 300) };
  }
}

function cityName(slug) {
  try {
    return getDisplayName(slug) || slug;
  } catch {
    return slug;
  }
}

function html(heading, fields, footer, warning) {
  const rows = fields
    .map(([k, v]) => `<tr><td style="padding:6px 12px;font-weight:700;color:#555;white-space:nowrap;vertical-align:top">${esc(k)}</td><td style="padding:6px 12px;white-space:pre-line">${esc(v)}</td></tr>`)
    .join("");
  return `<!DOCTYPE html><html><body style="margin:0;padding:24px;font-family:Arial,Helvetica,sans-serif;background:#f5f5f5">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden">
<tr><td style="background:#0077be;padding:18px 24px;color:#fff;font-size:18px;font-weight:900">${esc(heading)}</td></tr>
${warning ? `<tr><td style="background:#fef2f2;color:#b91c1c;padding:12px 24px;font-size:14px;font-weight:700;border-bottom:2px solid #fecaca">⚠ ${esc(warning)}</td></tr>` : ""}
<tr><td style="padding:16px 12px"><table cellpadding="0" cellspacing="0">${rows}</table></td></tr>
${footer ? `<tr><td style="padding:0 24px 20px;font-size:12px;color:#888">${esc(footer)}</td></tr>` : ""}
</table></body></html>`;
}

export function esc(s) {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
