// node --test tests/mailerlite-market.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  subscribeToNewsletter, groupFor, normalizeSource, parseWaitlistGroups, DEFAULT_GROUP_ID,
} from "../functions/_lib/mailerlite.js";

const DAYTONA = "204602202213320428";
const ASHEVILLE_WAIT = "900000000000000001";
const MACON_WAIT = "900000000000000002";

/**
 * A small stateful MailerLite: GET /subscribers/{email}, POST /subscribers (an
 * upsert: 201 when new, else 200 and supplied fields REPLACE the old values, as
 * documented), PUT /subscribers/{id},
 * POST /subscribers/{id}/groups/{group}. Records every call.
 */
function fakeMailerLite(seed = []) {
  const subs = new Map(seed.map((s, i) => [s.email, { id: String(1000 + i), fields: {}, groups: [], ...s }]));
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method || "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: u.pathname, body });
    const out = (status, data) => new Response(JSON.stringify({ data }), { status });
    let m;
    if (method === "GET" && (m = u.pathname.match(/^\/api\/subscribers\/(.+)$/))) {
      const s = subs.get(decodeURIComponent(m[1]));
      return s ? out(200, s) : new Response('{"message":"Not found"}', { status: 404 });
    }
    if (method === "POST" && u.pathname === "/api/subscribers") {
      const old = subs.get(body.email);
      if (old) {
        Object.assign(old.fields, body.fields);
        for (const id of body.groups) if (!old.groups.some((g) => g.id === id)) old.groups.push({ id });
        return out(200, old);
      }
      const s = { id: String(2000 + subs.size), email: body.email, status: "active", fields: body.fields ?? {}, groups: body.groups.map((id) => ({ id })) };
      subs.set(body.email, s);
      return out(201, s);
    }
    if (method === "PUT" && (m = u.pathname.match(/^\/api\/subscribers\/(\d+)$/))) {
      const s = [...subs.values()].find((x) => x.id === m[1]);
      Object.assign(s.fields, body.fields);
      if (body.groups) s.groups = body.groups.map((id) => ({ id }));
      return out(200, s);
    }
    if (method === "POST" && (m = u.pathname.match(/^\/api\/subscribers\/(\d+)\/groups\/(\d+)$/))) {
      const s = [...subs.values()].find((x) => x.id === m[1]);
      if (!s.groups.some((g) => g.id === m[2])) s.groups.push({ id: m[2] });
      return out(200, { id: m[2] });
    }
    return new Response("unexpected", { status: 500 });
  };
  return { subs, calls, writes: () => calls.filter((c) => c.method !== "GET") };
}

const env = {
  MAILERLITE_API_KEY: "test-key",
  MAILERLITE_SIGNUP_FIELDS: "1",
  MAILERLITE_WAITLIST_GROUPS: `asheville=${ASHEVILLE_WAIT}, macon=${MACON_WAIT}`,
};

test("new subscriber, no market → Daytona group, first-touch source and market", async () => {
  const ml = fakeMailerLite();
  const r = await subscribeToNewsletter(env, "New@B.co", { source: "events-feed" });
  assert.deepEqual(r, { ok: true, new: true, conversion: "new_subscriber", status: "created", list: "newsletter", market: "daytona" });
  const [create, put] = ml.writes();
  assert.deepEqual(create.body.groups, [DEFAULT_GROUP_ID]);
  assert.equal(create.body.fields, undefined, "never on the upsert, which could overwrite");
  assert.deepEqual(Object.keys(put.body), ["fields"], "groups and status are left alone");
  assert.deepEqual(put.body.fields, { signup_source: "events-feed", signup_market: "daytona" });
  assert.ok(create.body.opted_in_at);
  assert.equal(create.body.status, undefined, "status is never sent");
});

test("original acquisition source is preserved on a later sign-up", async () => {
  const ml = fakeMailerLite();
  await subscribeToNewsletter(env, "a@b.co", { source: "event-submit", market: "daytona" });
  const again = await subscribeToNewsletter(env, "a@b.co", { source: "subscribe-page", market: "daytona" });
  assert.equal(again.status, "existing");
  assert.equal(ml.writes().length, 2, "the second sign-up writes nothing");
  assert.deepEqual(ml.subs.get("a@b.co").fields, { signup_source: "event-submit", signup_market: "daytona" });
});

test("joining a second market adds a group without touching the first, or the fields", async () => {
  const ml = fakeMailerLite([{ email: "a@b.co", status: "active", fields: { signup_source: "post", signup_market: "daytona" }, groups: [{ id: DAYTONA }], opted_in_at: "2026-01-01 00:00:00" }]);
  const r = await subscribeToNewsletter(env, "a@b.co", { source: "events-feed", market: "asheville" });
  assert.deepEqual(r, { ok: true, conversion: "waitlist", status: "waitlisted", list: "waitlist", market: "asheville" });
  const [add] = ml.writes();
  assert.equal(add.path, `/api/subscribers/1000/groups/${ASHEVILLE_WAIT}`);
  assert.equal(add.body, undefined, "the group-assign call carries no fields, status or consent data");
  const s = ml.subs.get("a@b.co");
  assert.deepEqual(s.groups.map((g) => g.id), [DAYTONA, ASHEVILLE_WAIT]);
  assert.deepEqual(s.fields, { signup_source: "post", signup_market: "daytona" });
  assert.equal(s.opted_in_at, "2026-01-01 00:00:00");
});

test("each unlaunched city has its own waitlist; a new subscriber lands there", async () => {
  const ml = fakeMailerLite();
  assert.equal((await subscribeToNewsletter(env, "x@b.co", { market: "macon", source: "events-feed" })).status, "waitlisted");
  assert.deepEqual(ml.writes()[0].body.groups, [MACON_WAIT]);
  assert.deepEqual(ml.subs.get("x@b.co").fields, { signup_source: "events-feed", signup_market: "macon" });
});

test("a city with no newsletter and no waitlist group is refused, with no call", async () => {
  const ml = fakeMailerLite();
  for (const market of ["jacksonville", "nowhere", "../x", "constructor", "__proto__"]) {
    assert.deepEqual(await subscribeToNewsletter(env, "a@b.co", { market }), { ok: false, reason: "market_unavailable" }, market);
  }
  assert.equal(ml.calls.length, 0);
  assert.equal(groupFor(env, "constructor"), null);
});

test("unsubscribed, unconfirmed, bounced and junk subscribers are never written to", async () => {
  const ml = fakeMailerLite([
    { email: "u@b.co", status: "unsubscribed" },
    { email: "c@b.co", status: "unconfirmed" },
    { email: "x@b.co", status: "bounced" },
    { email: "j@b.co", status: "junk" },
  ]);
  assert.equal((await subscribeToNewsletter(env, "u@b.co", {})).reason, "unsubscribed");
  assert.equal((await subscribeToNewsletter(env, "c@b.co", { market: "asheville" })).reason, "unconfirmed");
  assert.equal((await subscribeToNewsletter(env, "x@b.co", {})).reason, "rejected");
  assert.equal((await subscribeToNewsletter(env, "j@b.co", {})).reason, "rejected");
  assert.equal(ml.writes().length, 0);
  assert.equal(ml.subs.get("u@b.co").status, "unsubscribed");
});

test("source labels: one rule, malformed labels become 'unknown'", async () => {
  assert.equal(normalizeSource("Events-Feed"), "events-feed");
  assert.equal(normalizeSource("vibe board"), "unknown");
  assert.equal(normalizeSource("<script>"), "unknown");
  assert.equal(normalizeSource("x".repeat(41)), "unknown");
  assert.equal(normalizeSource(""), "unknown");
  const ml = fakeMailerLite();
  await subscribeToNewsletter(env, "a@b.co", { source: "Robert'); DROP" });
  assert.equal(ml.subs.get("a@b.co").fields.signup_source, "unknown");
});

test("fields are only written when enabled", async () => {
  const ml = fakeMailerLite();
  await subscribeToNewsletter({ MAILERLITE_API_KEY: "k" }, "a@b.co", { source: "post" });
  assert.equal(ml.writes().length, 1);
  assert.equal(ml.writes()[0].body.fields, undefined);
});

test("simultaneous sign-ups: the first source is kept and only one counts", async () => {
  for (const order of [[0, 1], [1, 0]]) {
    const ml = fakeMailerLite();
    const real = globalThis.fetch;
    // Hold both lookups until both have answered 404, then let the creates land in the given order.
    let looked = 0, open;
    const both = new Promise((r) => (open = r));
    let n = 0;
    globalThis.fetch = async (url, init = {}) => {
      if (!init.method) { const res = await real(url, init); if (++looked === 2) open(); await both; return res; }
      if (init.method === "POST") await new Promise((r) => setTimeout(r, 15 * order[n++]));
      if (init.method === "PUT") await new Promise((r) => setTimeout(r, 40)); // the field write lands last
      return real(url, init);
    };
    const src = ["facebook", "instagram"];
    const res = await Promise.all(src.map((s) => subscribeToNewsletter(env, "a@b.co", { source: "subscribe-page", attribution: { source: s, landing: `/${s}/` } })));
    const winner = order.indexOf(0);
    assert.deepEqual(res.map((r) => r.conversion), winner === 0 ? ["new_subscriber", undefined] : [undefined, "new_subscriber"]);
    assert.ok(res.every((r) => r.ok), "both readers see success");
    const { fields, groups } = ml.subs.get("a@b.co");
    assert.equal(fields.signup_utm_source, src[winner]);
    assert.equal(fields.signup_landing, `/${src[winner]}/`, "never a mix of two visits");
    assert.deepEqual(groups, [{ id: DEFAULT_GROUP_ID }]);
  }
});

test("conversion types: new subscriber, new market, waitlist, and nothing on a repeat", async () => {
  const ml = fakeMailerLite([{ email: "old@b.co", status: "active", groups: [{ id: ASHEVILLE_WAIT }] }]);
  const kind = async (email, market) => { const r = await subscribeToNewsletter(env, email, { market }); return [r.conversion, r.new]; };
  assert.deepEqual(await kind("new@b.co", "daytona"), ["new_subscriber", true]);
  assert.deepEqual(await kind("new@b.co", "daytona"), [undefined, undefined]);
  assert.deepEqual(await kind("old@b.co", "daytona"), ["new_market", undefined]);
  assert.deepEqual(await kind("old@b.co", "asheville"), [undefined, undefined], "already waiting");
  assert.deepEqual(await kind("new@b.co", "macon"), ["waitlist", undefined], "an existing subscriber");
  assert.deepEqual(await kind("fresh@b.co", "macon"), ["waitlist", true], "a newcomer");
  assert.deepEqual(ml.subs.get("old@b.co").groups.map((g) => g.id), [ASHEVILLE_WAIT, DAYTONA], "memberships only grow");
});

test("a failed source write is retried once and never fails the sign-up", async () => {
  const ml = fakeMailerLite();
  const real = globalThis.fetch;
  let puts = 0;
  globalThis.fetch = async (url, init = {}) => (init.method === "PUT" && ++puts ? new Response("down", { status: 500 }) : real(url, init));
  const r = await subscribeToNewsletter(env, "a@b.co", { source: "post" });
  assert.deepEqual([r.ok, r.conversion, puts], [true, "new_subscriber", 2]);
  assert.equal(ml.subs.size, 1);
});

test("waitlist config parsing ignores malformed entries", () => {
  assert.deepEqual({ ...parseWaitlistGroups("asheville=1, macon = 2 ,bad,=3,x=abc,Up=4") }, { asheville: "1", macon: "2", up: "4" });
  assert.deepEqual({ ...parseWaitlistGroups(undefined) }, {});
});

test("MAILERLITE_GROUP_ID override still applies when no market is named", async () => {
  const ml = fakeMailerLite();
  await subscribeToNewsletter({ ...env, MAILERLITE_GROUP_ID: "999" }, "a@b.co");
  assert.deepEqual(ml.writes()[0].body.groups, ["999"]);
});

test("a lookup failure writes nothing and reports an error", async () => {
  globalThis.fetch = async () => new Response("down", { status: 503 });
  assert.deepEqual(await subscribeToNewsletter(env, "a@b.co", {}), { ok: false, reason: "error", detail: 503 });
});
