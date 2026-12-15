/**
 * src/pages/[city]/newsletter-banners.json.ts
 *
 * Static JSON feed of a market's newsletter banners, emitted at build time to
 *   https://godocity-site.pages.dev/<city>/newsletter-banners.json
 *
 * Editors manage banners in Sveltia ("Newsletter Banners" →
 * content/newsletter-banners/, outside src/content/, so no page is built).
 * normalizeBanners() (src/lib/newsletterBanners.js) checks each one (image
 * type, size, dates) and lists problems in `warnings` instead of failing the
 * build. The newsletter builder (godoevents-site) picks the banner for each
 * edition date from this list, so a seasonal design expires on its own.
 */
import type { APIRoute, GetStaticPaths } from "astro";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { allCitySlugs } from "../../lib/cityConfigs.js";
import { normalizeBanners } from "../../lib/newsletterBanners.js";

export const prerender = true;

const ORIGIN = "https://godocity-site.pages.dev";

const files = import.meta.glob<Record<string, unknown>>("/content/newsletter-banners/*.json", {
  eager: true,
  import: "default",
});

export const getStaticPaths: GetStaticPaths = () => allCitySlugs.map((city: string) => ({ params: { city } }));

/** Bytes of a file under public/ ("/images/x.png"), or null. Runs at build time. */
function read(publicPath: string): Uint8Array | null {
  let p: string;
  try {
    p = join(process.cwd(), "public", decodeURI(publicPath));
  } catch {
    return null;
  }
  return existsSync(p) ? readFileSync(p) : null;
}

export const GET: APIRoute = async ({ params }) => {
  const market = String(params.city);
  const list = Object.entries(files).map(([path, data]) => ({ id: path.split("/").pop()!.replace(/\.json$/, ""), data }));
  const { banners, warnings } = normalizeBanners(list, market, { origin: ORIGIN, read });
  for (const w of warnings) console.warn(`[newsletter-banners:${market}] ${w}`);

  return new Response(JSON.stringify({ generatedAt: new Date().toISOString(), market, banners, warnings }, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": "*",
    },
  });
};
