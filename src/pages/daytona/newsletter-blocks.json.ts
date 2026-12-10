/**
 * src/pages/daytona/newsletter-blocks.json.ts
 *
 * Static JSON feed of newsletter-only editorial blocks, emitted at build time to
 *   https://godocity-site.pages.dev/daytona/newsletter-blocks.json
 *
 * Blocks are authored in Sveltia ("Newsletter Blocks" collection) as JSON
 * files in content/newsletter-blocks/ at the repo root. That folder is outside
 * src/content/, so the site builds no page, listing, sitemap entry or redirect
 * for them: this feed is their only output. The GoDoDaytona newsletter builder
 * (godoevents-site, scripts/build-newsletter.ts) reads it each morning and runs
 * every enabled block whose `edition` is that day's send date.
 *
 * Only blocks from the last few days onward are listed, so the feed stays
 * small. Image paths are absolutised to this origin, like posts.json.
 */
import type { APIRoute } from "astro";

export const prerender = true;

const ORIGIN = "https://godocity-site.pages.dev";
/** Blocks whose edition is older than this many days are left out. */
const KEEP_DAYS = 7;

const files = import.meta.glob<Record<string, unknown>>("/content/newsletter-blocks/*.json", {
  eager: true,
  import: "default",
});

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

function absolutise(src: unknown): string | null {
  const s = str(src);
  if (!s) return null;
  const abs = /^https?:\/\//i.test(s) ? s : `${ORIGIN}${s.startsWith("/") ? "" : "/"}${s}`;
  try {
    return encodeURI(decodeURI(abs)); // uploads with spaces → %20 for email clients
  } catch {
    return encodeURI(abs);
  }
}

export const GET: APIRoute = async () => {
  const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);

  const blocks = Object.entries(files)
    .map(([path, d]) => {
      const items = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
      return {
        id: path.split("/").pop()!.replace(/\.json$/, ""),
        city: str(d.city) || "daytona",
        // Sveltia stores the date-only field as "YYYY-MM-DD"; tolerate a full ISO value.
        edition: str(d.edition).slice(0, 10),
        enabled: d.enabled !== false,
        // "lead" is the default; the retired "after-top-story" value also means lead.
        placement: str(d.placement) === "after-local-news" ? "after-local-news" : "lead",
        label: str(d.label) || "GoDo Picks",
        headline: str(d.headline),
        image: absolutise(d.image),
        photoCaption: str(d.photo_caption) || null,
        intro: str(d.intro) || null,
        items: items
          .map((it) => {
            // Older entries put "address | category" on the note's first line.
            let details = str(it.details);
            let note = str(it.note);
            const lines = note.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
            if (!details && lines.length > 1) {
              details = lines[0];
              note = lines.slice(1).join(" ");
            }
            return { name: str(it.name), details: details || null, note: note || null, url: str(it.url) || null };
          })
          .filter((it) => it.name),
        cta: str(d.cta_label) && str(d.cta_url) ? { label: str(d.cta_label), url: str(d.cta_url) } : null,
      };
    })
    .filter((b) => b.city === "daytona" && /^\d{4}-\d{2}-\d{2}$/.test(b.edition) && b.edition >= cutoff && b.headline)
    .sort((a, b) => a.edition.localeCompare(b.edition) || a.id.localeCompare(b.id));

  return new Response(JSON.stringify({ generatedAt: new Date().toISOString(), blocks }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
};
