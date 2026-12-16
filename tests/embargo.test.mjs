import { test } from "node:test";
import assert from "node:assert/strict";
import { isPublished, localToday, postCity, publishDay } from "../src/lib/embargo.js";

const post = (pubDate, extra = {}) => ({ id: "daytona/x.md", data: { pubDate: pubDate && new Date(pubDate), ...extra } });

test("a post dated today or earlier is live; a future one is embargoed", () => {
  const now = new Date("2026-12-16T10:30:00Z"); // 5:30 AM Eastern
  assert.equal(isPublished(post("2026-12-16"), now), true);
  assert.equal(isPublished(post("2026-12-01"), now), true);
  assert.equal(isPublished(post("2026-12-17"), now), false);
  assert.equal(isPublished(post(null), now), true);
});

test("the date flips at midnight in the market's time zone, not UTC", () => {
  // 11:30 PM Eastern on Dec 15 is already Dec 16 in UTC.
  const lateEvening = new Date("2026-12-16T04:30:00Z");
  assert.equal(localToday("America/New_York", lateEvening), "2026-12-15");
  assert.equal(isPublished(post("2026-12-16"), lateEvening), false);
  // San Diego is three hours behind: still Dec 15 at 2:30 AM UTC + 5h.
  const sd = { id: "sandiego/y.md", data: { pubDate: new Date("2026-12-16"), city: "sandiego" } };
  assert.equal(isPublished(sd, new Date("2026-12-16T06:30:00Z")), false);
  assert.equal(isPublished(sd, new Date("2026-12-16T08:30:00Z")), true);
});

test("market and day come from the post's city field or folder", () => {
  assert.equal(postCity({ id: "asheville/a.md", data: {} }), "asheville");
  assert.equal(postCity({ id: "a.md", data: { city: "Macon" } }), "macon");
  assert.equal(publishDay(post("2026-12-16")), "2026-12-16");
  assert.equal(publishDay({ data: { pubDate: "not a date" } }), null);
});
