// node --test tests/mailerlite-market.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { subscribeToNewsletter, groupFor, DEFAULT_GROUP_ID } from "../functions/_lib/mailerlite.js";

function stubFetch(status = "active") {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    return new Response(JSON.stringify({ data: { status, groups: body.groups.map((id) => ({ id })) } }), { status: 201 });
  };
  return calls;
}
const env = { MAILERLITE_API_KEY: "test-key" };

test("no market → Daytona group (backwards compatible)", async () => {
  const calls = stubFetch();
  const r = await subscribeToNewsletter(env, "a@b.co", { source: "subscribe-page" });
  assert.deepEqual(r, { ok: true, status: "created" });
  assert.deepEqual(calls[0].groups, [DEFAULT_GROUP_ID]);
  assert.equal(calls[0].fields, undefined);
});

test("daytona market → its configured group", async () => {
  const calls = stubFetch();
  await subscribeToNewsletter(env, "a@b.co", { market: "Daytona" });
  assert.deepEqual(calls[0].groups, ["204602202213320428"]);
});

test("market without a newsletter is refused, never added to another city", async () => {
  const calls = stubFetch();
  assert.deepEqual(await subscribeToNewsletter(env, "a@b.co", { market: "asheville" }), { ok: false, reason: "market_unavailable" });
  assert.deepEqual(await subscribeToNewsletter(env, "a@b.co", { market: "../x" }), { ok: false, reason: "market_unavailable" });
  assert.equal(calls.length, 0);
  assert.equal(groupFor(env, "nowhere"), null);
});

test("attribution fields only when enabled", async () => {
  const calls = stubFetch();
  await subscribeToNewsletter({ ...env, MAILERLITE_SIGNUP_FIELDS: "1" }, "a@b.co", { source: "events-feed", market: "daytona" });
  assert.deepEqual(calls[0].fields, { signup_source: "events-feed", signup_market: "daytona" });
});

test("MAILERLITE_GROUP_ID override still applies when no market is named", async () => {
  const calls = stubFetch();
  await subscribeToNewsletter({ ...env, MAILERLITE_GROUP_ID: "999" }, "a@b.co");
  assert.deepEqual(calls[0].groups, ["999"]);
});
