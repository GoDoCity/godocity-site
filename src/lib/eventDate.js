/**
 * src/lib/eventDate.js — the calendar day an event falls on, in its own city.
 *
 * Shared by the build-time render and the browser's live refresh, so both show
 * the same day whatever time zone the build machine or the reader is in.
 *
 *   "2026-12-31"                 a date with no time: that date, never shifted
 *   "2026-12-31T00:00:00"        all-day marker with no offset: that date
 *   "2026-12-31T20:00:00"        local clock time with no offset: that date
 *   "2026-12-31T20:00:00-05:00"  a moment in time: its day in the city
 *   "2027-01-01T00:00:00Z"       a moment in time (7 PM Eastern on Dec 31)
 *
 * `new Date("2026-12-31")` is midnight UTC, which is still Dec 30 in Florida.
 * That is why dates are read from the text and never through the local zone.
 */
export const DEFAULT_TIME_ZONE = "America/New_York";

const LOCAL_DATE = /^(\d{4}-\d{2}-\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/;

/** "YYYY-MM-DD" of the event in `timeZone`, or "" when there is no valid date. */
export function eventDayKey(raw, timeZone = DEFAULT_TIME_ZONE) {
  if (raw == null || raw === "") return "";
  // A Date object is always a moment. It cannot say "no time was given": midnight
  // UTC is also a real 7 PM Eastern start. CMS dates go through cmsEventDate().
  const isDate = raw instanceof Date;
  const local = isDate ? null : LOCAL_DATE.exec(String(raw).trim());
  if (local) {
    const day = new Date(`${local[1]}T12:00:00Z`);
    return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(local[1]) ? local[1] : "";
  }
  const at = isDate ? raw : new Date(String(raw).trim());
  if (Number.isNaN(at.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** Calendar-block labels: { dow: "THU", dowFull: "Thursday", day: "31", mon: "DEC", monFull: "Dec" }. Blank when undated. */
export function eventDayLabels(raw, timeZone = DEFAULT_TIME_ZONE) {
  const key = eventDayKey(raw, timeZone);
  if (!key) return { dow: "", dowFull: "", day: "", mon: "", monFull: "" };
  // Noon UTC, formatted in UTC: no zone can move the day.
  const noon = new Date(`${key}T12:00:00Z`);
  const part = (opts) => noon.toLocaleDateString("en-US", { timeZone: "UTC", ...opts });
  const monFull = part({ month: "short" });
  return { dow: part({ weekday: "short" }).toUpperCase(), dowFull: part({ weekday: "long" }), day: String(Number(key.slice(8))), mon: monFull.toUpperCase(), monFull };
}

/** "Thursday, December 31, 2026", or "" when undated. */
export function eventDayLong(raw, timeZone = DEFAULT_TIME_ZONE) {
  const key = eventDayKey(raw, timeZone);
  return key && new Date(`${key}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });
}

/** Sort comparator: by the event's own day (sources mix dates, UTC and offset times). */
export function byEventDay(rawA, rawB, timeZone = DEFAULT_TIME_ZONE) {
  return eventDayKey(rawA, timeZone).localeCompare(eventDayKey(rawB, timeZone));
}

/**
 * Engine request for a city's events from today on. The engine compares `from`
 * as text, so it must be a plain date: "2026-12-29" sorts before
 * "2026-12-29T00:00:00.000Z", and a timestamp dropped every event today that
 * has no time. "Today" is the city's, not UTC's, which changes at 7 PM Eastern.
 */
export function upcomingEventsUrl(engine, market, timeZone = DEFAULT_TIME_ZONE, now = new Date()) {
  return `${engine}/api/events?market=${encodeURIComponent(market)}&limit=75&from=${eventDayKey(now, timeZone)}`;
}

/** Longer than overnight: an exhibit or a season, which the engine dates "today" every day it runs. */
function isLongRun(start, end, timeZone) {
  const [from, to] = [eventDayKey(start, timeZone), eventDayKey(end, timeZone)];
  return !!from && !!to && Date.parse(to) - Date.parse(from) > 86_400_000;
}

/**
 * Sidebar order: events by day, then long runs. Listed by day, the runs would
 * fill the list every morning and hide the events that happen only once.
 */
export function bySidebarOrder(a, b, timeZone = DEFAULT_TIME_ZONE) {
  return Number(isLongRun(a.start, a.end, timeZone)) - Number(isLongRun(b.start, b.end, timeZone)) || byEventDay(a.start, b.start, timeZone);
}

/**
 * A CMS event's date as its editor wrote it. By the time Astro
 * hands it over, a date with no time and a 7 PM Eastern start are both midnight
 * UTC, so the Markdown source decides: date only → "YYYY-MM-DD", else UTC ISO.
 */
export function cmsDateValue(markdown, field, value) {
  const at = value ? new Date(value) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown ?? "")?.[1] ?? "";
  const line = new RegExp(`^${field}:[ \\t]*["']?(\\d{4}-\\d{2}-\\d{2})["']?[ \\t]*(?:#.*)?$`, "m").exec(front);
  return line ? line[1] : at.toISOString();
}
