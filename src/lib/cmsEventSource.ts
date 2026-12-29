/** The Markdown an editor saved for a CMS event, so a date with no time can be told apart from a timed one. */
const sources = import.meta.glob("/src/content/events/**/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

export function cmsEventSource(entry: { id: string }): string {
  return sources[`/src/content/events/${entry.id}`] ?? "";
}
