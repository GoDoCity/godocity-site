/**
 * tests/newsletter-layout.test.mjs — Sveltia newsletter layout → feed.
 * Run: npm test   (plain Node, no dependencies)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizeLayout, MOVABLE_SECTIONS } from "../src/lib/newsletterLayout.js";

const ids = (list) => list.filter((s) => s.enabled).map((s) => s.id);
const FULL = ["header", ...MOVABLE_SECTIONS, "footer"];

test("shipped layout file: every section on, default order, weather on, no overrides, no warnings", () => {
  const out = normalizeLayout(JSON.parse(readFileSync(new URL("../content/newsletter-layout/daytona.json", import.meta.url), "utf8")));
  assert.deepEqual(ids(out.sections), FULL);
  assert.equal(out.options.weather, true);
  assert.deepEqual(out.days, {});
  assert.deepEqual(out.warnings, []);
});

test("missing or garbage file → default layout", () => {
  for (const raw of [undefined, null, "x", [], {}, { sections: "lead" }, { sections: [] }]) {
    const out = normalizeLayout(raw);
    assert.deepEqual(ids(out.sections), FULL, JSON.stringify(raw));
    assert.ok(out.warnings.length > 0);
  }
});

test("reorder and switch off; header first and footer last no matter what", () => {
  const out = normalizeLayout({
    sections: [
      { section: "footer", enabled: false },
      { section: "trivia", enabled: true },
      { section: "lead", enabled: true },
      { section: "sponsor", enabled: false },
      { section: "header", enabled: false },
    ],
  });
  assert.deepEqual(ids(out.sections), ["header", "trivia", "lead", "footer"]);
  // Left-out sections are listed, switched off, so the feed is complete.
  assert.equal(out.sections.length, MOVABLE_SECTIONS.length + 2);
});

test("unknown and duplicate sections are dropped with a warning", () => {
  const out = normalizeLayout({ sections: [{ section: "lead" }, { section: "the-find" }, { section: "lead", enabled: false }] });
  assert.deepEqual(ids(out.sections), ["header", "lead", "footer"]);
  assert.equal(out.warnings.length, 2);
});

test("nothing switched on → default layout, never an empty edition", () => {
  const out = normalizeLayout({ sections: MOVABLE_SECTIONS.map((section) => ({ section, enabled: false })) });
  assert.deepEqual(ids(out.sections), FULL);
  assert.match(out.warnings.join(" "), /no section is switched on/);
});

test("weather can't be switched off; other options can", () => {
  const out = normalizeLayout({ sections: [{ section: "lead" }], options: { weather: false, poll: false, picks: "nope" } });
  assert.equal(out.options.weather, true);
  assert.equal(out.options.poll, false);
  assert.equal(out.options.picks, true); // bad value → default
  assert.equal(out.warnings.length, 2);
});

test("weekday overrides apply only when 'use a custom layout' is on and the list is usable", () => {
  const sat = [{ section: "lead" }, { section: "events" }, { section: "wrap" }];
  const out = normalizeLayout({
    sections: [{ section: "lead" }, { section: "events" }],
    days: {
      sat: { custom: true, sections: sat, options: { poll: "off", picks: "default", pulse: "on" } },
      fri: { custom: false, sections: [{ section: "trivia" }] }, // toggle off → ignored
      thu: { custom: true, sections: [{ section: "lead", enabled: false }] }, // nothing on → main list
      someday: { custom: true },
    },
  });
  assert.deepEqual(ids(out.days.sat.sections), ["header", "lead", "events", "wrap", "footer"]);
  assert.deepEqual(out.days.sat.options, { poll: false, pulse: true });
  assert.equal(out.days.fri, undefined);
  assert.equal(out.days.thu, undefined);
  assert.equal(out.days.someday, undefined);
});

test("feed shape matches what godoevents-site's parser reads (sections/options/days)", () => {
  const out = normalizeLayout({ sections: [{ section: "lead" }], days: { mon: { custom: true, sections: [{ section: "events" }] } } });
  for (const s of [...out.sections, ...out.days.mon.sections]) assert.deepEqual(Object.keys(s), ["id", "enabled"]);
  assert.deepEqual(Object.keys(out.options).sort(), ["picks", "poll", "presentingSponsor", "pulse", "weather", "whosPlaying"]);
});
