/**
 * tests/submissions.test.mjs — public form handlers + notification retry.
 * Run: npm test   (plain Node ≥ 18, no dependencies)
 *
 * Supabase and Resend are replaced by an in-process fetch mock, so this runs
 * offline and never sends mail. Real delivery is checked separately — see
 * supabase/SUBMISSIONS.md → "End-to-end test".
 */
const root = new URL("../functions/api/", import.meta.url).href;
const ad = await import(root + "advertise-inquiry.js");
const ev = await import(root + "submit.js");
const tip = await import(root + "submit-tip.js");
const vibe = await import(root + "vibe-submit.js");
const retry = await import(root + "notifications-retry.js");

const ENV = { RESEND_API_KEY: "re_test", SUPABASE_SERVICE_ROLE_KEY: "svc", SUPABASE_URL: "https://x.supabase.co", ADMIN_TOKEN: "admintok", MAILERLITE_API_KEY: "ml" };
let calls, opts;
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const method = init.method || "GET";
  calls.push({ url, method, body: init.body, headers: init.headers || {} });
  const r = route(url, method);
  return new Response(r.status === 204 ? null : (r.body ?? ""), { status: r.status ?? 200 });
};
function route(url, method) {
  if (url.includes("resend.com")) return opts.resendFail ? { status: 500, body: "boom" } : { status: 200, body: '{"id":"e1"}' };
  if (url.includes("mailerlite")) return { status: 200, body: JSON.stringify({ data: { status: "active", groups: [{ id: "204602202213320428" }] } }) };
  if (method === "GET" && url.includes("ip_hash=eq.")) return { status: 200, body: JSON.stringify(Array(opts.recent || 0).fill({ id: 1 })) };
  if (method === "GET" && url.includes("dedupe_key=eq.")) return { status: 200, body: JSON.stringify(opts.dup ? [{ id: "old" }] : []) };
  if (method === "GET" && url.includes("notify_status")) return { status: 200, body: JSON.stringify(opts.retryRows || []) };
  if (method === "POST" && url.includes("supabase")) return opts.storeFail ? { status: 404, body: "relation does not exist" } : { status: 201, body: JSON.stringify([{ id: "row-1", notify_attempts: 0, ...JSON.parse(calls.at(-1).body) }]) };
  if (method === "PATCH") return opts.patchFail ? { status: 400, body: "column notify_status does not exist" } : { status: 204 };
  return { status: 200, body: "[]" };
}
const O = "http://localhost:8798";
function form(path, fields, { accept, origin = O, extra = [], json } = {}) {
  const headers = { "cf-connecting-ip": "1.2.3.4" };
  if (accept) headers.Accept = accept;
  if (origin) headers.Origin = origin;
  if (json) { headers["Content-Type"] = "application/json"; return new Request(O + path, { method: "POST", headers, body: JSON.stringify(fields) }); }
  headers["Content-Type"] = "application/x-www-form-urlencoded";
  const p = new URLSearchParams(fields); for (const [k, v] of extra) p.append(k, v);
  return new Request(O + path, { method: "POST", headers, body: p.toString() });
}
const old = String(Date.now() - 10000);
const EV = { "event-title": "Jazz Night", "event-date": "2026-12-20", "event-venue": "Bandshell", "event-city": "Daytona Beach", "event-description": "Live jazz <b>by</b> the sea", "contact-name": "Pat", "contact-email": "Pat@Example.com", "event-url": "jazz.example", startedAt: old };
const TIP = { city: "daytona", "tip-name": "Sam", "tip-email": "sam@example.com", "tip-subject": "Road closure", "tip-story": "Main St closed\nall week", "newsletter-optin": "true", startedAt: old };
const AD = { fullName: "Jane Smith", businessName: "Acme Co", email: "jane@acme.com", market: "daytona", startedAt: old };
const VB = { city: "daytona", first_name: "Lee", last_name: "Ray", email: "lee@example.com", category: "", message: "Loved the beach cleanup today!" };

let pass = 0, fail = 0;
async function t(name, handler, request, o, check, env = ENV) {
  calls = []; opts = o || {};
  const res = await handler({ request, env });
  const body = (res.headers.get("content-type") || "").includes("json") ? await res.json() : null;
  const r = { status: res.status, body, loc: res.headers.get("Location"), calls,
    resend: calls.filter(c => c.url.includes("resend.com")).map(c => ({ ...JSON.parse(c.body), key: c.headers["Idempotency-Key"] })),
    inserts: calls.filter(c => c.method === "POST" && c.url.includes("supabase")).map(c => ({ url: c.url, row: JSON.parse(c.body) })),
    patches: calls.filter(c => c.method === "PATCH").map(c => JSON.parse(c.body)) };
  let problem; try { problem = check(r); } catch (e) { problem = "threw " + e.message; }
  if (problem) { fail++; console.log("FAIL", name, "→", problem, JSON.stringify({ status: r.status, body: r.body, urls: calls.map(c => c.method + " " + c.url.slice(0, 90)) })); }
  else { pass++; console.log("ok  ", name); }
}
const sentTo = (r) => r.resend[0]?.to?.[0];

// ── Events ──
await t("event: stored + emailed to desk, escaped, normalized", ev.onRequestPost, form("/api/submit", EV), {}, (r) => {
  if (r.status !== 200 || !r.body.ok) return "status";
  const row = r.inserts[0]?.row; if (!r.inserts[0].url.endsWith("/event_submissions")) return "table";
  if (row.contact_email !== "pat@example.com" || row.url !== "https://jazz.example/" || row.ip_hash.length !== 64 || row.dedupe_key.length !== 64 || row.notify_status !== "pending") return "row " + JSON.stringify(row);
  const m = r.resend[0]; if (sentTo(r) !== "daytona@godocity.com" || m.from !== "GoDoCity <notifications@godocity.com>" || m.reply_to !== "pat@example.com") return "addr " + JSON.stringify([m.from, m.to, m.reply_to]);
  if (!m.html.includes("&lt;b&gt;by&lt;/b&gt;") || m.html.includes("<b>by</b>")) return "html not escaped";
  if (m.key !== "event_submissions-row-1-0") return "idempotency " + m.key;
  if (r.patches[0]?.notify_status !== "sent" || r.patches[0].notify_attempts !== 1) return "patch " + JSON.stringify(r.patches);
});
await t("event: env recipient override", ev.onRequestPost, form("/api/submit", EV), {}, (r) => sentTo(r) === "events@example.com" ? null : sentTo(r), { ...ENV, EVENTS_NOTIFY_TO: "events@example.com", NOTIFY_TO: "x@example.com" });
await t("event: NOTIFY_TO fallback", ev.onRequestPost, form("/api/submit", EV), {}, (r) => sentTo(r) === "x@example.com" ? null : sentTo(r), { ...ENV, NOTIFY_TO: "x@example.com" });
await t("event: email fails → ok, flagged failed", ev.onRequestPost, form("/api/submit", EV), { resendFail: true }, (r) => r.status === 200 && r.patches[0]?.notify_status === "failed" && /Resend 500/.test(r.patches[0].notify_error) ? null : "x");
await t("event: store fails, email ok → ok", ev.onRequestPost, form("/api/submit", EV), { storeFail: true }, (r) => r.status === 200 && r.resend.length === 1 && !r.resend[0].key ? null : "x");
await t("event: both fail → 502 with message", ev.onRequestPost, form("/api/submit", EV), { storeFail: true, resendFail: true }, (r) => r.status === 502 && /couldn't save/.test(r.body.error) ? null : "x");
await t("event: duplicate within 24h → ok, nothing new", ev.onRequestPost, form("/api/submit", EV), { dup: true }, (r) => r.status === 200 && r.body.duplicate && !r.inserts.length && !r.resend.length ? null : "x");
await t("event: rate limited → 429", ev.onRequestPost, form("/api/submit", EV), { recent: 10 }, (r) => r.status === 429 && !r.inserts.length ? null : "x");
await t("event: honeypot → silent ok", ev.onRequestPost, form("/api/submit", { ...EV, "bot-field": "x" }), {}, (r) => r.status === 200 && !r.calls.length ? null : "x");
await t("event: too fast → silent ok", ev.onRequestPost, form("/api/submit", { ...EV, startedAt: String(Date.now()) }), {}, (r) => r.status === 200 && !r.calls.length ? null : "x");
await t("event: cross-origin → 403", ev.onRequestPost, form("/api/submit", EV, { origin: "https://evil.example" }), {}, (r) => r.status === 403 ? null : "x");
for (const [n, f, re] of [["bad date", { "event-date": "12/20" }, /start date/], ["end before start", { "event-end-date": "2026-12-01" }, /end date/], ["no venue", { "event-venue": "" }, /Venue/], ["bad email", { "contact-email": "x@" }, /email/], ["bad url", { "event-url": "not a url" }, /website/], ["link in title", { "event-title": "http://spam" }, /Links/]])
  await t("event validation: " + n, ev.onRequestPost, form("/api/submit", { ...EV, ...f }), {}, (r) => r.status === 400 && re.test(r.body.error) && !r.calls.length ? null : JSON.stringify(r.body));

// ── Tips ──
await t("tip: stored with newsletter status, emailed, multiline kept", tip.onRequestPost, form("/api/submit-tip", TIP), {}, (r) => {
  const row = r.inserts[0]?.row; if (!r.inserts[0]?.url.endsWith("/community_tips")) return "table";
  if (row.newsletter_status !== "subscribed" || !row.newsletter_opt_in || row.story !== "Main St closed\nall week" || row.city !== "daytona") return JSON.stringify(row);
  if (sentTo(r) !== "daytona@godocity.com" || r.resend[0].reply_to !== "sam@example.com" || !/Road closure/.test(r.resend[0].subject)) return "mail";
  return r.status === 200 && r.patches[0]?.notify_status === "sent" ? null : "status";
});
await t("tip: unknown city → daytona", tip.onRequestPost, form("/api/submit-tip", { ...TIP, city: "atlantis" }), {}, (r) => r.inserts[0].row.city === "daytona" ? null : "x");
await t("tip: no opt-in → not_requested, no MailerLite call", tip.onRequestPost, form("/api/submit-tip", { ...TIP, "newsletter-optin": "false" }), {}, (r) => r.inserts[0].row.newsletter_status === "not_requested" && !r.calls.some(c => c.url.includes("mailerlite")) ? null : "x");
await t("tip: both fail → 502 (no false success)", tip.onRequestPost, form("/api/submit-tip", TIP), { storeFail: true, resendFail: true }, (r) => r.status === 502 && r.body.ok === false ? null : "x");
await t("tip: nothing configured → 502", tip.onRequestPost, form("/api/submit-tip", { ...TIP, "newsletter-optin": "false" }), {}, (r) => r.status === 502 && !r.calls.length ? null : "x", {});
await t("tip: duplicate → ok once", tip.onRequestPost, form("/api/submit-tip", TIP), { dup: true }, (r) => r.body.duplicate && !r.inserts.length ? null : "x");
await t("tip: rate limited → 429", tip.onRequestPost, form("/api/submit-tip", TIP), { recent: 5 }, (r) => r.status === 429 ? null : "x");
await t("tip validation: empty story", tip.onRequestPost, form("/api/submit-tip", { ...TIP, "tip-story": "  " }), {}, (r) => r.status === 400 ? null : "x");

// ── Advertising ──
await t("ad: stored + emailed to sales@, founding tier", ad.onRequestPost, form("/api/advertise-inquiry", { ...AD, foundingPartnerTier: "premier" }, { accept: "application/json" }), {}, (r) => {
  const row = r.inserts[0]?.row; if (!r.inserts[0]?.url.endsWith("/advertise_inquiries")) return "table";
  if (!row.interests.includes("founding-partner") || row.notify_status !== "pending" || !row.dedupe_key) return JSON.stringify(row);
  if (sentTo(r) !== "sales@godocity.com" || r.resend[0].from !== "GoDoCity Advertising <advertising@godocity.com>" || !/Premier Partner/.test(r.resend[0].subject)) return JSON.stringify(r.resend[0].from);
  return r.status === 200 && r.body.redirect === "/daytona/advertise/thanks/" && r.patches[0].notify_status === "sent" ? null : "status";
});
await t("ad: NOTIFY_FROM used when no ad-specific sender", ad.onRequestPost, form("/api/advertise-inquiry", AD, { accept: "application/json" }), {}, (r) => r.resend[0].from === "GoDo <n@godocity.com>" ? null : r.resend[0].from, { ...ENV, NOTIFY_FROM: "GoDo <n@godocity.com>" });
await t("ad: duplicate → ok, no resend", ad.onRequestPost, form("/api/advertise-inquiry", AD, { accept: "application/json" }), { dup: true }, (r) => r.status === 200 && !r.resend.length ? null : "x");
await t("ad: both fail → 502", ad.onRequestPost, form("/api/advertise-inquiry", AD, { accept: "application/json" }), { storeFail: true, resendFail: true }, (r) => r.status === 502 && r.body.code === "delivery_failed" ? null : "x");
await t("ad: no-JS error redirect", ad.onRequestPost, form("/api/advertise-inquiry", { ...AD, email: "x" }), {}, (r) => r.loc === "/daytona/advertise/?inquiry=email#contact" ? null : r.loc);
await t("ad: rate limited", ad.onRequestPost, form("/api/advertise-inquiry", AD, { accept: "application/json" }), { recent: 5 }, (r) => r.status === 429 ? null : "x");

// ── Vibe (existing behaviour kept) ──
const cat = (await import(new URL("../src/lib/vibeBoard.js", import.meta.url).href)).VIBE_CATEGORIES[0];
const catId = cat.id ?? cat.value ?? cat.slug ?? cat;
await t("vibe: stored pending, notification tracked, shared sender", vibe.onRequestPost, form("/api/vibe-submit", { ...VB, category: catId }, { json: true }), {}, (r) => {
  if (r.status !== 200 || !r.body.ok) return "status " + JSON.stringify(r.body);
  if (r.inserts[0]?.row.status && r.inserts[0].row.status !== "pending") return "status field";
  if (sentTo(r) !== "daytona@godocity.com" || r.resend[0].from !== "GoDoCity <notifications@godocity.com>" || r.resend[0].reply_to) return JSON.stringify([r.resend[0].from, r.resend[0].to, r.resend[0].reply_to]);
  return r.patches[0]?.notify_status === "sent" ? null : "no patch";
});
await t("vibe: notify columns missing → still ok", vibe.onRequestPost, form("/api/vibe-submit", { ...VB, category: catId }, { json: true }), { patchFail: true }, (r) => r.status === 200 && r.body.ok ? null : "x");
await t("vibe: insert fails → 502 as before", vibe.onRequestPost, form("/api/vibe-submit", { ...VB, category: catId }, { json: true }), { storeFail: true }, (r) => r.status === 502 ? null : "x");
await t("vibe: no Resend key → ok, recorded failed", vibe.onRequestPost, form("/api/vibe-submit", { ...VB, category: catId }, { json: true }), {}, (r) => r.status === 200 && r.patches[0]?.notify_status === "failed" ? null : JSON.stringify(r.patches), { ...ENV, RESEND_API_KEY: "" });

// ── Retry endpoint ──
const admin = (method, q = "", tok = "admintok") => new Request(O + "/api/notifications-retry" + q, { method, headers: { Authorization: "Bearer " + tok } });
await t("retry: no token → 401", retry.onRequestPost, admin("POST", "", "wrong"), {}, (r) => r.status === 401 ? null : r.status);
await t("retry: dry run lists, sends nothing", retry.onRequestPost, admin("POST", "?kind=event&dry=1"), { retryRows: [{ id: "a", title: "T", notify_attempts: 1 }] }, (r) => r.body.results.event.found === 1 && !r.resend.length && !r.patches.length ? null : JSON.stringify(r.body));
await t("retry: resends failed rows, records attempt", retry.onRequestPost, admin("POST", "?kind=tip"), { retryRows: [{ id: "b", city: "daytona", name: "S", email: "s@e.com", subject: "Sub", story: "x", notify_attempts: 2 }] }, (r) => {
  const q = decodeURIComponent(r.calls[0].url); if (!q.includes("notify_status.eq.failed") || !q.includes("notify_attempts=lt.5")) return "query " + q;
  return r.body.results.tip.sent === 1 && r.patches[0].notify_attempts === 3 && r.resend[0].key === "community_tips-b-2" ? null : JSON.stringify(r.body);
});
await t("retry: vibe only pending-moderation posts", retry.onRequestPost, admin("POST", "?kind=vibe&dry=1"), {}, (r) => r.calls[0].url.includes("status=eq.pending") ? null : r.calls[0].url);
await t("retry: GET config shows addresses, no secrets", retry.onRequestGet, admin("GET"), {}, (r) => {
  const s = JSON.stringify(r.body); if (s.includes("re_test") || s.includes("svc") || s.includes("admintok")) return "leaks secret";
  return r.body.resendKeySet && r.body.forms.advertise.to === "sales@godocity.com" && r.body.forms.event.to === "daytona@godocity.com" ? null : s;
});
await t("retry: missing Resend key → 503", retry.onRequestPost, admin("POST"), {}, (r) => r.status === 503 ? null : r.status, { ...ENV, RESEND_API_KEY: "" });

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
