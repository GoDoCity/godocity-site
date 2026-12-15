// node --test workers/godocity-router/test/router.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import worker, { route, parseMarkets, publicLocation } from "../src/index.ts";

const M = parseMarkets("daytona, Sandiego ");

test("event paths for listed markets go to the events origin", () => {
  assert.deepEqual(route("/daytona/events/", M), { to: "events", kind: "feed" });
  assert.deepEqual(route("/daytona/events", M), { to: "events", kind: "feed" });
  assert.deepEqual(route("/daytona/events/submit/", M), { to: "events", kind: "submit" });
  assert.deepEqual(route("/daytona/events/e/88463/", M), { to: "events", kind: "event" });
  assert.deepEqual(route("/daytona/events/e/88463-we-three-kings-peabody/", M), { to: "events", kind: "event" });
  assert.deepEqual(route("/daytona/events/sitemap.xml", M), { to: "events", kind: "sitemap" });
  assert.deepEqual(route("/sandiego/events/", M), { to: "events", kind: "feed" });
  assert.deepEqual(route("/_ev/feed.abc123.css", M), { to: "events", kind: "asset" });
  assert.deepEqual(route("/api/newsletter", M), { to: "events", kind: "api" });
});

test("everything else stays on godocity-site", () => {
  for (const p of [
    "/", "/daytona/", "/daytona/posts/x/", "/daytona/events/fhsaa-semifinal/", "/daytona/events.json",
    "/asheville/events/", "/daytona/events/e/abc/", "/daytona/events/e/", "/api/subscribe",
    "/sitemap-index.xml", "/robots.txt", "/_astro/x.css", "/images/a.png", "/daytona/eventsx/",
  ]) assert.deepEqual(route(p, M), { to: "site" }, p);
});

test("origin redirects are rewritten to the public host", () => {
  const o = "https://godoevents-site.pages.dev";
  assert.equal(publicLocation("https://godoevents-site.pages.dev/daytona/events/e/1-new-slug/", o, "godocity.com", "https://godocity.com/daytona/events/e/1-old/"), "https://godocity.com/daytona/events/e/1-new-slug/");
  assert.equal(publicLocation("/daytona/events/", o, "godocity.com", "https://godocity.com/daytona/events"), "https://godocity.com/daytona/events/");
  assert.equal(publicLocation("https://tickets.example/x", o, "godocity.com", "https://godocity.com/"), "https://tickets.example/x");
  assert.equal(publicLocation(null, o, "godocity.com", "https://godocity.com/"), null);
});

function stubFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: string[] = [];
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input.url;
    calls.push(url);
    return handler(url, init);
  }) as typeof fetch;
  return { calls, restore: () => { globalThis.fetch = real; } };
}
const env = { EVENTS_ORIGIN: "https://godoevents-site.pages.dev", EVENT_MARKETS: "daytona" };

test("routed page: origin fetched, noindex removed, Location rewritten", async () => {
  const f = stubFetch((url) => new Response("ok", { status: 301, headers: { location: "https://godoevents-site.pages.dev/daytona/events/", "x-robots-tag": "noindex, nofollow" } }));
  try {
    const res = await worker.fetch(new Request("https://godocity.com/daytona/events?utm_source=nl"), env);
    assert.equal(f.calls[0], "https://godoevents-site.pages.dev/daytona/events?utm_source=nl");
    assert.equal(res.headers.get("location"), "https://godocity.com/daytona/events/");
    assert.equal(res.headers.get("x-robots-tag"), null);
  } finally { f.restore(); }
});

test("feed falls back to godocity-site when the events origin fails", async () => {
  const f = stubFetch((url) => url.startsWith("https://godoevents-site") ? new Response("boom", { status: 503 }) : new Response("static feed", { status: 200 }));
  try {
    const res = await worker.fetch(new Request("https://godocity.com/daytona/events/"), env);
    assert.equal(await res.text(), "static feed");
    assert.equal(f.calls.length, 2);
  } finally { f.restore(); }
});

test("non-event paths pass through untouched", async () => {
  const f = stubFetch(() => new Response("site"));
  try {
    const res = await worker.fetch(new Request("https://godocity.com/daytona/posts/x/"), env);
    assert.equal(await res.text(), "site");
    assert.equal(f.calls[0], "https://godocity.com/daytona/posts/x/");
  } finally { f.restore(); }
});

test("sign-up POST is forwarded with its body; API keeps the origin's noindex", async () => {
  let sent = "";
  const f = stubFetch(async (_url, init) => { sent = await new Response(init?.body as BodyInit).text(); return new Response("{}", { headers: { "x-robots-tag": "noindex" } }); });
  try {
    const res = await worker.fetch(new Request("https://godocity.com/api/newsletter", { method: "POST", body: '{"email":"a@b.co"}', headers: { "content-type": "application/json" } }), env);
    assert.equal(sent, '{"email":"a@b.co"}');
    assert.equal(res.headers.get("x-robots-tag"), "noindex");
  } finally { f.restore(); }
});
