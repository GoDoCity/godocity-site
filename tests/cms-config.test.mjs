// Sveltia config stays in step with the GoDo at the Movies schema, in every
// market's news collection (any collection with a "review" field).
// Run: node --test tests/cms-config.test.mjs (part of npm test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import yaml from "js-yaml";
import { SERIES_IDS, SPOILER_LEVELS, MPA_RATINGS, IMAGE_PERMISSIONS } from "../src/lib/review.js";

const cfg = yaml.load(readFileSync(new URL("../public/admin/config.yml", import.meta.url), "utf8"));
const news = cfg.collections.filter((c) => (c.fields ?? []).some((f) => f.name === "review"));
const field = (c, name) => c.fields.find((f) => f.name === name);
const values = (f) => (f.options ?? []).map((o) => (typeof o === "string" ? o : o.value));

test("at least one news collection offers the review fields", () => {
  assert.ok(news.length >= 1);
});

for (const c of news) {
  test(`${c.name}: Series, Spoilers, MPA and permission options match src/lib/review.js`, () => {
    assert.deepEqual(values(field(c, "series")).sort(), [...SERIES_IDS].sort());
    const review = field(c, "review");
    assert.deepEqual(values(review.fields.find((f) => f.name === "spoilers")), Object.keys(SPOILER_LEVELS));
    assert.deepEqual(values(review.fields.find((f) => f.name === "mpaRating")), MPA_RATINGS);
    const credit = field(c, "heroCredit");
    assert.deepEqual(values(credit.fields.find((f) => f.name === "permission")), Object.keys(IMAGE_PERMISSIONS));
  });

  test(`${c.name}: Author list includes Sean Mallon and Cinema is a subtopic`, () => {
    assert.ok(values(field(c, "author")).includes("Sean Mallon"));
    assert.ok(values(field(c, "subtopic")).includes("Cinema"));
  });
}
