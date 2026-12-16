/**
 * src/lib/embargo.js
 *
 * Scheduled articles: a post whose Publish Date is after today (in its
 * market's time zone) is embargoed — no page, no listing, no feed entry, no
 * sitemap row — until a build on or after that date. The daily scheduled
 * rebuild (workers/scheduled-rebuild) runs just after midnight and again
 * before the newsletter build, so a post dated for an edition is live before
 * that edition is assembled.
 *
 * Pure (no astro:content) so tests/embargo.test.mjs can run it under node.
 */
import { getCityConfig } from "./cityConfigs.js";

export const DEFAULT_TIME_ZONE = "America/New_York";

/** "YYYY-MM-DD" for `now` in `timeZone`. */
export function localToday(timeZone = DEFAULT_TIME_ZONE, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The market a post belongs to: its `city` field, else its folder (posts/<city>/…). */
export function postCity(post) {
  const city = String(post?.data?.city ?? "").toLowerCase().trim();
  if (city) return city;
  const id = String(post?.id ?? "");
  return id.includes("/") ? id.split("/")[0].toLowerCase() : "daytona";
}

/**
 * The post's Publish Date as a calendar day. Date-only CMS values
 * ("2026-12-16") are parsed as UTC midnight, so the UTC day is the day the
 * editor picked (same rule as daytona/posts.json.ts).
 */
export function publishDay(post) {
  const v = post?.data?.pubDate ?? post?.data?.date ?? post?.data?.published;
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

/** True when the post may be published now: no date, or its date has arrived in its market. */
export function isPublished(post, now = new Date()) {
  const day = publishDay(post);
  if (!day) return true;
  const tz = getCityConfig(postCity(post))?.timeZone ?? DEFAULT_TIME_ZONE;
  return day <= localToday(tz, now);
}
