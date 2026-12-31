// node --test tests/signup-attribution.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { attributionFields, subscribeToNewsletter, SIGNUP_FIELDS } from "../functions/_lib/mailerlite.js";
import { onRequestPost } from "../functions/api/subscribe.js";
import { daysPhrase } from "../src/lib/newsletterSchedule.js";

const GROUP = "204602202213320428";
const env = { MAILERLITE_API_KEY: "test-key", MAILERLITE_SIGNUP_FIELDS: "1" };
const FB = { source: "facebook", medium: "paid", campaign: "nye-2027", content: "video-a", landing: "/daytona/posts/nye/", via: "utm" };

/** MailerLite stub. existing = the subscriber the lookup finds, if any. */
function stub({ existing = null, createStatus = 201 } = {}) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method: init.method || "GET", path: new URL(url).pathname, body });
    if (!init.method) return existing ? Response.json({ data: existing }) : new Response("{}", { status: 404 });
    if (createStatus >= 400) return new Response('{"message":"no"}', { status: createStatus });
    return Response.json({ data: { id: "1", status: "active", groups: [{ id: GROUP }] } }, { status: createStatus });
  };
  return calls;
}
const post = async (body) => {
  const res = await onRequestPost({ request: new Request("https://godocity.com/api/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }), env });
  return { status: res.status, body: await res.json() };
};

test("a new subscriber counts once and stores the first-touch campaign", async () => {
  const calls = stub();
  const r = await post({ email: "a@b.co", source: "article-sidebar", market: "daytona", attribution: FB });
  assert.deepEqual([r.body.new, r.body.conversion], [true, "new_subscriber"]);
  const fields = calls.at(-1).body.fields;
  assert.deepEqual(fields, {
    signup_source: "article-sidebar", signup_market: "daytona", signup_utm_source: "facebook", signup_utm_medium: "paid",
    signup_utm_campaign: "nye-2027", signup_utm_content: "video-a", signup_landing: "/daytona/posts/nye/",
  });
  assert.deepEqual(Object.keys(fields).sort(), [...SIGNUP_FIELDS].sort(), "SIGNUP_FIELDS lists every field written");
});

test("existing subscribers, honeypot hits and failures never count, and never overwrite", async () => {
  let calls = stub({ existing: { id: "9", status: "active", groups: [{ id: GROUP }] } });
  assert.equal((await post({ email: "a@b.co", attribution: FB })).body.new, undefined);
  assert.equal(calls.length, 1, "lookup only");
  calls = stub({ existing: { id: "9", status: "active", groups: [] } });
  const joined = await post({ email: "a@b.co", attribution: FB });
  assert.deepEqual([joined.body.status, joined.body.new, joined.body.conversion], ["created", undefined, "new_market"]);
  assert.equal(calls.at(-1).body, undefined, "fields untouched");
  stub({ existing: { id: "9", status: "unsubscribed", groups: [] } });
  assert.equal((await post({ email: "a@b.co" })).body.new, undefined);
  calls = stub();
  assert.equal((await post({ email: "a@b.co", nl_hp: "bot" })).body.conversion, undefined);
  assert.equal(calls.length, 0, "honeypot never reaches MailerLite");
  for (const s of [422, 500]) {
    stub({ createStatus: s });
    const r = await post({ email: "a@b.co" });
    assert.deepEqual([r.body.ok, r.body.conversion], [false, undefined]);
  }
  stub({ createStatus: 200 }); // a double click: the parallel request already created it
  assert.equal((await post({ email: "a@b.co" })).body.conversion, undefined);
});

test("fields stay off until the MailerLite fields exist", async () => {
  const calls = stub();
  await subscribeToNewsletter({ MAILERLITE_API_KEY: "k" }, "a@b.co", { attribution: FB });
  assert.equal(calls.at(-1).body.fields, undefined);
});

test("attributionFields drops addresses, markup, long values and odd types", () => {
  assert.deepEqual(attributionFields({ source: "me@x.com", medium: "<b>", campaign: "x".repeat(61), content: 5, landing: "https://x.com/" }), {});
  assert.deepEqual(attributionFields({ landing: "/a/?email=me@x.com" }), {});
  for (const bad of [null, undefined, "x", 3, []]) assert.deepEqual(attributionFields(bad), {});
});

// ── public/js/signup.js in a small fake browser ──
const code = fs.readFileSync(new URL("../public/js/signup.js", import.meta.url), "utf8");
function visit(url, { referrer = "", store = new Map() } = {}) {
  const u = new URL(url), on = {}, went = [];
  const window = {
    location: { search: u.search, pathname: u.pathname, hostname: u.hostname, assign: (x) => went.push(x) },
    sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
  };
  vm.runInNewContext(code, { window, document: { referrer, addEventListener: (t, f) => (on[t] = f) }, URL, URLSearchParams });
  return { api: window.godoSignup, store, on, went, at: { ...window.godoSignup.attribution() } };
}
const S = "https://godocity.com";

test("campaign tags survive article → subscribe page, and first touch wins", () => {
  const a = visit(`${S}/daytona/posts/nye/?utm_source=Facebook&utm_medium=paid&utm_campaign=NYE 2027`);
  assert.deepEqual(a.at, { source: "facebook", medium: "paid", campaign: "nye-2027", via: "utm", landing: "/daytona/posts/nye/" });
  const b = visit(`${S}/daytona/subscribe/?utm_source=instagram`, { referrer: `${S}/daytona/posts/nye/`, store: a.store });
  assert.deepEqual(b.at, a.at);
});

test("untagged visits are read from the referrer; tags later replace the guess", () => {
  const src = (r, q = "") => { const { at } = visit(`${S}/daytona/${q}`, { referrer: r }); return `${at.source}/${at.medium}`; };
  assert.equal(src(""), "direct/none");
  assert.equal(src("https://l.facebook.com/"), "facebook/referral");
  assert.equal(src("https://l.instagram.com/"), "instagram/referral");
  assert.equal(src("https://www.google.com/"), "google/referral");
  assert.equal(src("https://notfacebook.com/"), "notfacebook.com/referral");
  assert.equal(src("", "?fbclid=SECRET"), "facebook/referral");
  assert.equal(src("", "?gclid=SECRET"), "google/cpc");
  const a = visit(`${S}/daytona/?fbclid=SECRET`);
  assert.ok(![...a.store.values()].join().includes("SECRET"), "click ids are not stored");
  assert.equal(visit(`${S}/daytona/?utm_source=newsletter`, { store: a.store }).at.source, "newsletter");
});

test("a sign-up box hands the address over once, never in the URL", () => {
  const a = visit(`${S}/daytona/`);
  const form = { getAttribute: (n) => ({ "data-signup": "newsletter-banner", action: "/daytona/subscribe/" })[n], querySelector: () => ({ value: " a@b.co " }) };
  let stopped = false;
  a.on.submit({ target: form, preventDefault: () => (stopped = true) });
  assert.ok(stopped);
  assert.deepEqual(a.went, ["/daytona/subscribe/"]);
  const b = visit(`${S}/daytona/subscribe/`, { store: a.store });
  assert.deepEqual({ ...b.api.take() }, { email: "a@b.co", source: "newsletter-banner" });
  assert.equal(b.api.take(), null, "a refresh finds nothing");
});

test("tracked Facebook and Instagram article links are stored with the sign-up", async () => {
  for (const [network, referrer] of [["facebook", "https://l.facebook.com/"], ["instagram", "https://l.instagram.com/"]]) {
    const landing = "/daytona/posts/new-year/";
    const article = visit(`${S}${landing}?utm_source=${network}&utm_medium=social&utm_campaign=new-year-2027&fbclid=X`, { referrer });
    visit(`${S}/daytona/events/`, { referrer: `${S}${landing}`, store: article.store }); // reads another page first
    const page = visit(`${S}/daytona/subscribe/`, { referrer: `${S}/daytona/events/`, store: article.store });
    const calls = stub();
    await post({ email: "a@b.co", source: "subscribe-page", market: "daytona", attribution: page.api.attribution() });
    assert.deepEqual(calls.at(-1).body.fields, {
      signup_source: "subscribe-page", signup_market: "daytona", signup_utm_source: network, signup_utm_medium: "social",
      signup_utm_campaign: "new-year-2027", signup_landing: landing,
    });
  }
});

test("daysPhrase", () => {
  const d = ["mon", "wed", "thu", "fri", "sat"];
  assert.equal(daysPhrase(d), "Monday and Wednesday through Saturday");
  assert.equal(daysPhrase(d, "or"), "Monday or Wednesday through Saturday");
  assert.equal(daysPhrase(["fri", "mon", "wed"]), "Monday, Wednesday and Friday");
  assert.equal(daysPhrase(["mon", "tue"]), "Monday and Tuesday");
  assert.equal(daysPhrase(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), "day");
});
