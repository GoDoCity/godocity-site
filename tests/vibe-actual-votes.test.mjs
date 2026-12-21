/**
 * tests/vibe-actual-votes.test.mjs — Vibe Check public results show actual
 * recorded votes only; the manual adjustment history stays for auditing.
 * Run: npm test   (plain Node, no dependencies, no network: fetch is stubbed)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { onRequestGet, onRequestPost } from "../functions/api/vibe-admin.js";

const ENV = { ADMIN_TOKEN: "synthetic-admin-token", SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-key", SUPABASE_URL: "https://synthetic.supabase.test" };
const auth = { Authorization: `Bearer ${ENV.ADMIN_TOKEN}` };

// Synthetic poll mirroring the audit finding: 3 actual votes, +89 in offsets.
const REAL = { "Coffee": 2, "Tea": 1 };
const ADJUSTMENTS = [
  { id: 2, poll_id: "daytona-coffee", option_label: "Coffee", delta: 60, note: null, created_at: "2026-10-16T12:00:00Z" },
  { id: 1, poll_id: "daytona-coffee", option_label: "Tea", delta: 29, note: null, created_at: "2026-10-15T12:00:00Z" },
];

function stubFetch() {
  const writes = [];
  globalThis.fetch = async (url, init = {}) => {
    const u = new URL(url);
    const method = init.method ?? "GET";
    if (method === "HEAD") {
      const option = u.searchParams.get("option_selected")?.replace(/^eq\./, "");
      const n = option ? (REAL[option] ?? 0) : Object.values(REAL).reduce((a, b) => a + b, 0);
      return new Response(null, { status: 200, headers: { "Content-Range": `*/${n}` } });
    }
    if (u.pathname.endsWith("/vibe_check_adjustments") && method === "GET") return Response.json(ADJUSTMENTS);
    writes.push({ url: String(url), method });
    return Response.json([{}], { status: 201 });
  };
  return writes;
}

test("admin view: public counts are the actual votes; offsets and history are reported for audit only", async () => {
  stubFetch();
  const res = await onRequestGet({ request: new Request("https://godocity.com/api/vibe-admin?poll=daytona-coffee&option=Coffee&option=Tea", { headers: auth }), env: ENV });
  const d = await res.json();
  assert.equal(d.ok, true);
  assert.equal(d.public_counts, "actual");
  assert.deepEqual(d.displayed, { Coffee: 2, Tea: 1 });
  assert.equal(d.displayed_total, 3);
  assert.equal(d.real_total, 3);
  assert.deepEqual(d.offsets, { Coffee: 60, Tea: 29 }, "history still totals +89");
  assert.deepEqual(d.previously_shown, { Coffee: 62, Tea: 30 });
  assert.equal(d.previously_shown_total, 92);
  assert.equal(d.adjustments.length, 2, "full adjustment log returned, nothing dropped");
});

test("new adjustments are refused (410) and nothing is written; the log is never deleted", async () => {
  const writes = stubFetch();
  const res = await onRequestPost({
    request: new Request("https://godocity.com/api/vibe-admin", { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ poll_id: "daytona-coffee", option_label: "Coffee", delta: 10 }) }),
    env: ENV,
  });
  assert.equal(res.status, 410);
  assert.deepEqual(writes, []);
  const src = readFileSync(new URL("../functions/api/vibe-admin.js", import.meta.url), "utf8");
  assert.ok(!/method:\s*"DELETE"/.test(src), "no delete path for adjustments");
});

test("admin still requires the token", async () => {
  stubFetch();
  const res = await onRequestGet({ request: new Request("https://godocity.com/api/vibe-admin?poll=daytona-coffee"), env: ENV });
  assert.equal(res.status, 401);
});

test("public poll widget reads actual votes only (no adjustment offsets)", () => {
  const src = readFileSync(new URL("../src/components/SidebarPoll.astro", import.meta.url), "utf8");
  const code = src.split(/\r?\n/).filter((l) => !/^\s*\/\//.test(l)).join("\n");
  assert.ok(!code.includes('from("vibe_check_adjustments")'), "SidebarPoll no longer reads vibe_check_adjustments");
  assert.ok(code.includes('from("vibe_check_votes")'));
  assert.ok(!/offsets\[/.test(code), "no offsets added to counts");
});
