import { cmsDateValue } from "./eventDate.js";

/** The Markdown an editor saved for each CMS event. */
const sources = import.meta.glob("/src/content/events/**/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/**
 * A CMS event's date for display, sorting and feeds: "YYYY-MM-DD" when the
 * editor gave no time, else a UTC ISO string. Use this, never the Date in
 * `entry.data`: there, "2026-12-31" and Dec 30 at 7 PM Eastern are identical.
 */
export function cmsEventDate(entry: { id: string; data: any }, field: "eventDate" | "endDate"): string | null {
  return cmsDateValue(sources[`/src/content/events/${entry.id}`] ?? "", field, entry.data[field]);
}
