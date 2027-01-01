/**
 * functions/api/subscribe.js — newsletter sign-up.
 *
 * POST /api/subscribe   (JSON {email, source?, market?, attribution?, nl_hp?} or form-urlencoded)
 *   market — a city slug (src/lib/cityConfigs.js); omitted = Daytona. Sent by
 *            godoevents-site's /api/newsletter proxy for the events pages.
 *   → 200 {ok:true, status:"created"|"existing"|"waitlisted", list, market}
 *         only when MailerLite reports the subscriber active in the group.
 *         plus conversion "new_subscriber" | "new_market" | "waitlist" when
 *         something new happened, and new:true when the address was new to
 *         MailerLite. Count only `conversion`: a honeypot hit has none.
 *         "waitlisted" = a city whose newsletter hasn't launched (its waitlist).
 *   → 400 {ok:false, error}  invalid / refused / previously unsubscribed
 *   → 503 {ok:false, error}  MAILERLITE_API_KEY not bound in Pages env
 *   → 502 {ok:false, error}  MailerLite failed
 *
 * GET never subscribes: link scanners and prefetchers follow URLs, so the
 * /daytona/subscribe/?email= page POSTs here from its script instead.
 * `nl_hp` is a honeypot field — filled in = bot, silently accepted. It used to
 * be named `website`, which browser autofill can fill for real people, who
 * then saw a success screen without being subscribed. The legacy name is no
 * longer read.
 */
import { attributionFields, subscribeToNewsletter, normalizeSource } from "../_lib/mailerlite.js";
import { getNewsletterGroupId } from "../../src/lib/cityConfigs.js";

export async function onRequestPost({ request, env }) {
  let data = {};
  const type = request.headers.get("content-type") || "";
  const isJson = type.includes("application/json");
  try {
    if (isJson) data = await request.json();
    else data = Object.fromEntries(new URLSearchParams(await request.text()));
  } catch {
    return json({ ok: false, error: "Couldn't read that request." }, 400);
  }

  // A plain (no-JS) form post gets sent back to the page with a status flag
  // instead of a JSON body. The email is not echoed into that URL.
  const back = (status) => {
    if (isJson) return null;
    const market = String(data.market || "").trim().toLowerCase();
    const url = new URL(`/${getNewsletterGroupId(market) ? market : "daytona"}/subscribe/`, request.url);
    url.searchParams.set("status", status);
    return Response.redirect(url.toString(), 303);
  };

  if (data.nl_hp) { // honeypot
    console.warn("[subscribe] honeypot tripped; not subscribing");
    return back("created") || json({ ok: true, status: "created" });
  }

  const result = await subscribeToNewsletter(env, data.email, {
    ip: request.headers.get("cf-connecting-ip") || undefined,
    // Same label rule as godoevents-site's proxy; a malformed label is "unknown".
    source: data.source ? normalizeSource(data.source) : "subscribe-page",
    market: data.market ? String(data.market) : undefined,
    attribution: data.attribution,
  });

  if (result.conversion) {
    // One countable line per genuine conversion, with no personal data.
    const a = attributionFields(data.attribution);
    console.log(JSON.stringify({ event: "signup_conversion", type: result.conversion, new_to_network: !!result.new, market: result.market, utm_source: a.signup_utm_source, utm_medium: a.signup_utm_medium, utm_campaign: a.signup_utm_campaign }));
  }

  if (!isJson) return back(result.ok ? result.status : result.reason);
  if (result.ok) return json({ ok: true, status: result.status, list: result.list, market: result.market, conversion: result.conversion, new: result.new });
  switch (result.reason) {
    case "invalid":
      return json({ ok: false, error: "That doesn't look like a valid email address." }, 400);
    case "market_unavailable":
      return json({ ok: false, error: "The newsletter for that city hasn't launched yet." }, 400);
    case "unconfirmed":
      return json({ ok: false, error: "That address is waiting to be confirmed. Check your inbox for our confirmation email." }, 400);
    case "unsubscribed":
      return json({ ok: false, error: "That address unsubscribed earlier, so we can't re-add it automatically. Email daytona@godocity.com and we'll restore it." }, 400);
    case "rejected":
      return json({ ok: false, error: "We couldn't add that address. Please check it and try again." }, 400);
    case "not_configured":
      console.error("[subscribe] MAILERLITE_API_KEY is not set for this Pages environment");
      return json({ ok: false, error: "Sign-ups are briefly unavailable. Please try again soon." }, 503);
    default:
      return json({ ok: false, error: "Something went wrong on our end. Please try again." }, 502);
  }
}

export function onRequestGet() {
  return json({ ok: false, error: "Use POST." }, 405);
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}
