/**
 * src/pages/[city]/newsletter-blocks.json.ts
 *
 * Static JSON feed of a market's newsletter-only blocks, emitted at build time to
 *   https://godocity-site.pages.dev/<city>/newsletter-blocks.json
 * (replaces src/pages/daytona/newsletter-blocks.json.ts; same URL for Daytona).
 *
 * Blocks are authored in Sveltia ("Newsletter Blocks") as JSON files in
 * content/newsletter-blocks/ at the repo root, outside src/content/, so the
 * site builds no page, listing, sitemap entry or redirect for them: this feed
 * is their only output. The newsletter builder (godoevents-site,
 * scripts/build-newsletter.ts → src/lib/newsletter/lead.ts) reads it each
 * morning. A Lead block may feature an original article (`sourcePost`, the
 * post's slug); the builder fills empty fields from that article and only
 * runs it once the article is live. `ifBumped` says what happens when a
 * sponsored lead takes the slot; `allowRepeat` lets an article lead again;
 * `relevantUntil` stops a seasonal block (and its carry-overs) after a date.
 *
 * Blocks from the last few weeks onward are listed (carry-overs and the
 * repeat check look back), so the feed stays small. Image paths are
 * absolutised to this origin, like posts.json.
 */
import type { APIRoute, GetStaticPaths } from "astro";
import { allCitySlugs } from "../../lib/cityConfigs.js";

export const prerender = true;

const ORIGIN = "https://godocity-site.pages.dev";
/** Blocks whose edition is older than this many days are left out (lead.ts carries for 14). */
const KEEP_DAYS = 21;

const files = import.meta.glob<Record<string, unknown>>("/content/newsletter-blocks/*.json", {
  eager: true,
  import: "default",
});

export const getStaticPaths: GetStaticPaths = () => allCitySlugs.map((city: string) => ({ params: { city } }));

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const day = (v: unknown): string | null => (/^\d{4}-\d{2}-\d{2}/.test(str(v)) ? str(v).slice(0, 10) : null);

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

/** Sveltia's relation widget stores the post's slug; tolerate a path or URL. */
function postSlug(v: unknown): string | null {
  const s = str(v).replace(/[?#].*$/, "").replace(/\/+$/, "");
  return s ? s.split("/").pop()!.replace(/\.mdx?$/, "") : null;
}

export const GET: APIRoute = async ({ params }) => {
  const market = String(params.city);
  const cutoff = new Date(Date.now() - KEEP_DAYS * 864e5).toISOString().slice(0, 10);

  const blocks = Object.entries(files)
    .map(([path, d]) => {
      const items = Array.isArray(d.items) ? (d.items as Record<string, unknown>[]) : [];
      return {
        id: path.split("/").pop()!.replace(/\.json$/, ""),
        city: str(d.city).toLowerCase() || "daytona",
        // Sveltia stores the date-only field as "YYYY-MM-DD"; tolerate a full ISO value.
        edition: day(d.edition) ?? "",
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
        sourcePost: postSlug(d.source_post),
        allowRepeat: d.allow_repeat === true,
        ifBumped: str(d.if_bumped) === "next-edition" ? "next-edition" : "move-down",
        relevantUntil: day(d.relevant_until),
      };
    })
    .filter((b) => b.city === market && b.edition && b.edition >= cutoff && (b.headline || b.sourcePost))
    .sort((a, b) => a.edition.localeCompare(b.edition) || a.id.localeCompare(b.id));

  return new Response(JSON.stringify({ generatedAt: new Date().toISOString(), market, blocks }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
};
