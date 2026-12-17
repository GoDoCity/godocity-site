/**
 * tests/newsletter-banners.test.mjs — Sveltia newsletter banners → feed.
 * Run: npm test   (plain Node, no dependencies)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { imageInfo, normalizeBanners, MAX_BYTES } from "../src/lib/newsletterBanners.js";

const PNG = readFileSync(new URL("../public/images/newsletter/gododaytona-banner.png", import.meta.url));

/** A minimal GIF header (w×h) with `frames` graphic-control extensions. */
function gif(w, h, frames, pad = 0) {
  const head = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, w & 255, w >> 8, h & 255, h >> 8, 0, 0, 0];
  const frame = [0x21, 0xf9, 0x04, 0, 0, 0, 0, 0, 0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  return new Uint8Array([...head, ...Array(frames).fill(frame).flat(), ...new Array(pad).fill(0), 0x3b]);
}
const WEBP = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...new Array(20).fill(0)]);

const FILES = {
  "/images/newsletter/gododaytona-banner.png": PNG,
  "/images/holiday.gif": gif(1280, 420, 12),
  "/images/holiday-still.png": PNG,
  "/images/one-frame.gif": gif(1280, 420, 1),
  "/images/huge.gif": gif(1280, 420, 3, MAX_BYTES + 10),
  "/images/narrow.gif": gif(320, 100, 1),
  "/images/new.webp": WEBP,
};
const io = { origin: "https://godocity-site.pages.dev", read: (p) => FILES[p] ?? null };
const banner = (id, data) => ({ id, data: { market: "daytona", alt: "Alt", ...data } });

test("image facts from file headers: PNG size, GIF animation, WebP recognised", () => {
  assert.deepEqual(imageInfo(PNG), { type: "png", width: 1200, height: 400, animated: false, frames: 1 });
  assert.equal(imageInfo(gif(1280, 420, 12)).animated, true);
  assert.equal(imageInfo(gif(1280, 420, 1)).animated, false);
  assert.equal(imageInfo(gif(1280, 420, 12)).width, 1280);
  assert.equal(imageInfo(WEBP).type, "webp");
  assert.equal(imageInfo(new Uint8Array(30)), null);
});

test("shipped default banner: usable, absolute URL, proportions kept", () => {
  const data = JSON.parse(readFileSync(new URL("../content/newsletter-banners/daytona-default.json", import.meta.url), "utf8"));
  const { banners, warnings } = normalizeBanners([{ id: "daytona-default", data }], "daytona", io);
  assert.deepEqual(warnings, []);
  assert.equal(banners.length, 1);
  assert.equal(banners[0].role, "default");
  assert.equal(banners[0].src, "https://godocity-site.pages.dev/images/newsletter/gododaytona-banner.png");
  assert.equal(banners[0].width, 1200);
  assert.equal(banners[0].height, 400);
});

test("per market: other markets' banners and 'off' banners are left out", () => {
  const { banners } = normalizeBanners([
    banner("a", { role: "default", image: "/images/newsletter/gododaytona-banner.png" }),
    banner("b", { role: "default", market: "macon", image: "/images/newsletter/gododaytona-banner.png" }),
    banner("c", { role: "off", image: "/images/newsletter/gododaytona-banner.png" }),
  ], "daytona", io);
  assert.deepEqual(banners.map((b) => b.id), ["a"]);
});

test("animated GIF with a still for Outlook; without one, a first-frame warning", () => {
  const { banners, warnings } = normalizeBanners([
    banner("with", { role: "seasonal", start: "2026-12-15", end: "2026-12-31", image: "/images/holiday.gif", static_image: "/images/holiday-still.png" }),
    banner("without", { role: "seasonal", start: "2027-01-01", image: "/images/holiday.gif" }),
  ], "daytona", io);
  assert.equal(banners.length, 2);
  const w = banners.find((b) => b.id === "with");
  assert.equal(w.animated, true);
  assert.equal(w.staticSrc, "https://godocity-site.pages.dev/images/holiday-still.png");
  assert.match(warnings.join(" "), /without: animated GIF without a still image/);
});

test("unsafe banners are left out with a reason, never break the feed", () => {
  const { banners, warnings } = normalizeBanners([
    banner("webp", { role: "default", image: "/images/new.webp" }),
    banner("huge", { role: "default", image: "/images/huge.gif" }),
    banner("missing", { role: "default", image: "/images/nope.png" }),
    banner("linked", { role: "default", image: "https://example.com/x.png" }),
    banner("noimage", { role: "default" }),
    banner("backwards", { role: "seasonal", start: "2026-12-31", end: "2026-12-01", image: "/images/one-frame.gif" }),
    banner("nodates", { role: "seasonal", image: "/images/one-frame.gif" }),
  ], "daytona", io);
  assert.deepEqual(banners, []);
  assert.equal(warnings.length, 7);
  assert.match(warnings.join(" | "), /WebP/);
  assert.match(warnings.join(" | "), /MB \(max/);
});

test("narrow image is kept but flagged; unknown role reads as default", () => {
  const { banners, warnings } = normalizeBanners([banner("n", { role: "weird", image: "/images/narrow.gif" })], "daytona", io);
  assert.equal(banners[0].role, "default");
  assert.match(warnings.join(" "), /320px wide/);
});
