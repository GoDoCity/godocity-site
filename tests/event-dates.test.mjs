/**
 * tests/event-dates.test.mjs — event days on the sidebar, homepage and CMS feed.
 * Regression: New Year's Eve events showed "WED 30 DEC" in Florida browsers.
 * Run: npm test   (plain Node, no dependencies)
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { byEventDay, bySidebarOrder, cmsDateValue, eventDayKey, eventDayLabels, eventDayLong, upcomingEventsUrl } from "../src/lib/eventDate.js";
import { getTimeZoneForCity } from "../src/lib/cityConfigs.js";

const ET = "America/New_York";

/** Stored start → the day the site must show. Shapes and values are from the live engine feed. */
const CASES = [
  ["2026-12-31", "THU 31 DEC", "Eventbrite and visitor bureau: a date with no time"],
  ["2027-01-01", "FRI 1 JAN", "date only, first day of the year"],
  ["2026-12-31T00:00:00", "THU 31 DEC", "all-day marker with no offset"],
  ["2026-12-31T20:00:00", "THU 31 DEC", "local clock time with no offset"],
  ["2026-12-31T19:00:00-05:00", "THU 31 DEC", "News Daytona Beach: midnight UTC is the next day"],
  ["2026-12-30T20:00:00-05:00", "WED 30 DEC", "evening show the UTC build put on Dec 31"],
  ["2027-01-01T04:30:00Z", "THU 31 DEC", "Ticketmaster: 11:30 PM Eastern"],
  ["2027-01-15T00:00:00Z", "THU 14 JAN", "Ticketmaster: a real 7 PM show, not a date with no time"],
  ["2026-07-05T03:30:00Z", "SAT 4 JUL", "daylight time: 11:30 PM Eastern"],
  ["2026-07-05T04:30:00Z", "SUN 5 JUL", "daylight time: 12:30 AM Eastern"],
];
const show = (raw, tz) => { const d = eventDayLabels(raw, tz); return `${d.dow} ${d.day} ${d.mon}`; };

for (const [raw, want, why] of CASES) {
  test(`${raw} shows ${want} (${why})`, () => assert.equal(show(raw, ET), want));
}

test("the day does not depend on the time zone of the build machine or the reader", () => {
  const script = `
    import { eventDayLabels } from ${JSON.stringify(new URL("../src/lib/eventDate.js", import.meta.url).href)};
    const out = ${JSON.stringify(CASES.map((c) => c[0]))}.map((r) => { const d = eventDayLabels(r, "${ET}"); return d.dow + " " + d.day + " " + d.mon; });
    console.log(JSON.stringify({ offset: new Date("2026-12-31T00:00:00Z").getTimezoneOffset(), out }));`;
  const offsets = new Set();
  for (const TZ of ["UTC", ET, "America/Los_Angeles", "Asia/Tokyo"]) {
    const run = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", script], { env: { ...process.env, TZ }, encoding: "utf8" }));
    offsets.add(run.offset);
    assert.deepEqual(run.out, CASES.map((c) => c[1]), TZ);
  }
  assert.equal(offsets.size, 4, "each run really used its own time zone");
});

test("each city uses its own time zone", () => {
  assert.equal(getTimeZoneForCity("daytona"), ET);
  assert.equal(getTimeZoneForCity("no-such-city"), ET);
  const late = "2027-01-01T06:00:00Z"; // 10 PM in San Diego, 1 AM in Daytona Beach
  assert.equal(show(late, getTimeZoneForCity("sandiego")), "THU 31 DEC");
  assert.equal(show(late, getTimeZoneForCity("daytona")), "FRI 1 JAN");
});

test("rows sort by the day they show", () => {
  const rows = ["2026-12-31", "2026-12-31T01:00:00Z", "2026-12-30"]; // the middle one is Dec 30, 8 PM
  assert.deepEqual([...rows].sort((a, b) => byEventDay(a, b, ET)), ["2026-12-31T01:00:00Z", "2026-12-30", "2026-12-31"]);
});

test("a missing or broken date shows no day instead of a wrong one", () => {
  for (const raw of [null, undefined, "", "soon", "2026-02-31", new Date(NaN)]) {
    assert.equal(eventDayKey(raw, ET), "");
    assert.deepEqual(eventDayLabels(raw, ET), { dow: "", dowFull: "", day: "", mon: "", monFull: "" });
  }
});

test("CMS dates: date only stays a date, a 7 PM start stays a moment", () => {
  // Both reach the site as the same kind of midnight-UTC Date object.
  const md = (line) => `---\ntitle: X\n${line}\nlocation: Y\n---\nBody\neventDate: 1999-01-01\n`;
  const midnight = new Date("2026-12-31T00:00:00Z");
  assert.equal(cmsDateValue(md("eventDate: 2026-12-31"), "eventDate", midnight), "2026-12-31");
  assert.equal(cmsDateValue(md("eventDate: '2026-12-31'\r"), "eventDate", midnight), "2026-12-31");
  assert.equal(cmsDateValue(md("eventDate: 2026-12-30T19:00:00-05:00"), "eventDate", midnight), "2026-12-31T00:00:00.000Z");
  assert.equal(show(cmsDateValue(md("eventDate: 2026-12-30T19:00:00-05:00"), "eventDate", midnight), ET), "WED 30 DEC");
  assert.equal(cmsDateValue(md("eventDate: 2026-12-31"), "endDate", undefined), null);
});

test("a CMS event on Dec 31 at 7 PM Eastern never shows January 1", () => {
  // 7 PM Eastern in winter (8 PM in summer) is exactly midnight UTC the next day.
  const md = "---\neventDate: 2026-12-31T19:00:00-05:00\n---\n";
  const parsed = new Date("2026-12-31T19:00:00-05:00"); // what Astro passes on
  assert.equal(parsed.toISOString(), "2027-01-01T00:00:00.000Z");
  assert.equal(eventDayKey(parsed, ET), "2026-12-31");
  assert.equal(eventDayLong(cmsDateValue(md, "eventDate", parsed), ET), "Thursday, December 31, 2026");
  assert.equal(show(new Date("2026-07-04T20:00:00-04:00"), ET), "SAT 4 JUL");
});

test("every page that shows CMS events reads the editor's date, not the Date object", () => {
  const root = new URL("../src/", import.meta.url);
  const users = readdirSync(root, { recursive: true })
    .map((f) => String(f).replaceAll("\\", "/"))
    .filter((f) => /\.(astro|ts|js)$/.test(f))
    .map((f) => [f, readFileSync(new URL(f.split("/").map(encodeURIComponent).join("/"), root), "utf8")])
    .filter(([, src]) => /await getCollection\("events"\)/.test(src));
  assert.deepEqual(users.map(([f]) => f).sort(), [
    "lib/getMergedCityEvents.ts", "pages/[city]/events/[slug].astro", "pages/[city]/events/index.astro",
    "pages/daytona/events.json.ts", "pages/daytona/index.astro",
  ]);
  for (const [f, src] of users) assert.match(src, /cmsEventDate\(e(vent)?, "eventDate"\)/, f);
  assert.doesNotMatch(users.find(([f]) => f.endsWith("[slug].astro"))[1], /new Date\([\w.]*(eventDate|endDate)\)/);
});

test("the engine is asked for events from the city's today, as a plain date", () => {
  const from = (now, tz) => new URL(upcomingEventsUrl("https://engine.test", "daytona", tz, new Date(now))).searchParams.get("from");
  assert.equal(from("2026-12-29T17:00:00Z", ET), "2026-12-29");
  assert.equal(from("2026-12-30T02:00:00Z", ET), "2026-12-29", "9 PM Eastern is still today");
  assert.equal(from("2026-12-30T05:01:00Z", ET), "2026-12-30", "just past midnight");
  assert.equal(from("2026-12-30T05:01:00Z", "America/Los_Angeles"), "2026-12-29");
  // The engine compares text: today's events with no time must not sort before `from`.
  assert.ok("2026-12-29" >= from("2026-12-29T17:00:00Z", ET));
  for (const f of ["components/SidebarEventsList.astro", "lib/events.js", "pages/daytona/index.astro"]) {
    assert.doesNotMatch(readFileSync(new URL(`../src/${f}`, import.meta.url), "utf8"), /&from=|setUTCHours/, f);
  }
});

test("long runs follow dated events, so they cannot push New Year's Eve off the list", () => {
  const rows = [
    { t: "Magic of Lights", start: "2026-12-30", end: "2027-01-02" },
    { t: "Art exhibition", start: "2026-12-30", end: "2027-02-27" },
    { t: "Trivia Night", start: "2026-12-30", end: "2026-12-30" },
    { t: "No end date", start: "2026-12-30", end: null },
    { t: "NYE party (ends after midnight)", start: "2026-12-31", end: "2027-01-01" },
    { t: "NYE show", start: "2026-12-31T22:00:00-05:00", end: "2027-01-01T00:30:00-05:00" },
  ];
  assert.deepEqual([...rows].sort((a, b) => bySidebarOrder(a, b, ET)).map((r) => r.t), [
    "Trivia Night", "No end date", "NYE party (ends after midnight)", "NYE show", "Magic of Lights", "Art exhibition",
  ]);
});

test("the sidebar never reads a day through the machine's own time zone", () => {
  const src = readFileSync(new URL("../src/components/SidebarEventsList.astro", import.meta.url), "utf8");
  assert.doesNotMatch(src, /getDate\(\)|weekday:|month:/);
  assert.equal(src.match(/eventDayLabels\(e\.start_datetime, tz\)/g)?.length, 2, "live rows and live slides");
  assert.match(src, /eventDayLabels\(e\.data\.eventDate, timeZone\)/, "build-time rows");
});
