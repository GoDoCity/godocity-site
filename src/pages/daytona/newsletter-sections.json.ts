/**
 * src/pages/daytona/newsletter-sections.json.ts
 *
 * Static JSON feed of the GoDoDaytona newsletter layout, emitted at build time to
 *   https://godocity-site.pages.dev/daytona/newsletter-sections.json
 *
 * Editors set it in Sveltia ("Newsletter Layout" → content/newsletter-layout/
 * daytona.json, outside src/content/ so no page is built from it). The file is
 * validated and given safe defaults by normalizeLayout() (src/lib/
 * newsletterLayout.js); problems are listed in `warnings` rather than failing
 * the site build. The GoDoDaytona builder (godoevents-site, scripts/
 * build-newsletter.ts) fetches this feed each morning; if it can't, it uses
 * its own src/data/newsletter-sections.json.
 */
import type { APIRoute } from "astro";
import { normalizeLayout } from "../../lib/newsletterLayout.js";

export const prerender = true;

const files = import.meta.glob<Record<string, unknown>>("/content/newsletter-layout/daytona.json", {
  eager: true,
  import: "default",
});

export const GET: APIRoute = async () => {
  const raw = Object.values(files)[0];
  const layout = normalizeLayout(raw);
  for (const w of layout.warnings) console.warn(`[newsletter-sections] ${w}`);

  return new Response(JSON.stringify({ generatedAt: new Date().toISOString(), city: "daytona", ...layout }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
};
