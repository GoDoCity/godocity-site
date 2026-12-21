/**
 * src/integrations/seo-files.mjs — build-time search files for the static site.
 *
 * After `astro build` it reads the finished HTML in dist/ and writes:
 *   /sitemap-index.xml          — lists every sitemap below
 *   /sitemap-network.xml        — pages outside a market (home, DIY, journalists…)
 *   /<market>/sitemap.xml       — one per market, editorial pages
 *   /<market>/news-sitemap.xml  — Google News: NewsArticle pages from the last 48 h
 * Only pages that would be indexed are listed: a page with a noindex robots
 * meta, a 404, an admin page or a _redirects source is left out. <lastmod>
 * comes from the page's article:modified_time, else its published time.
 *
 * Event sitemaps (/<market>/events/sitemap.xml) are served by godoevents-site
 * through the godocity.com routing Worker. They are listed in the index only
 * when the build has EVENTS_SITEMAP_MARKETS set (e.g. "daytona"), so the index
 * never points at a URL that doesn't exist yet.
 *
 * Preview builds (Cloudflare Pages branch other than "main") also get
 * `X-Robots-Tag: noindex` on every path, added to dist/_headers.
 *
 * Must run after generate-redirects (it reads dist/_redirects).
 */
import { readFile, writeFile, mkdir, appendFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_URL = "https://godocity.com";
const NEWS_WINDOW_MS = 48 * 3600 * 1000;
const EXCLUDE = [/^\/404\/?$/, /^\/admin\//, /\/vibe-check\/admin\//, /^\/api\//];

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function isProduction(env = process.env) {
  return env.CF_PAGES_BRANCH ? env.CF_PAGES_BRANCH === "main" : true;
}

/** Facts a sitemap needs from one page's HTML. */
export function readPage(html) {
  const meta = (prop) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`, "i"))?.[1];
  const robots = meta("robots") || "";
  const canonical = html.match(/<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)?.[1];
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join(" ");
  return {
    noindex: /noindex/i.test(robots),
    canonical,
    lastmod: meta("article:modified_time") || meta("article:published_time"),
    published: meta("article:published_time"),
    isNews: /"@type":"NewsArticle"/.test(ld),
    title: html.match(/<title>([^<]*)<\/title>/i)?.[1]?.split(/\s\|\s/)[0],
  };
}

/** Source paths of every 301/302 in a _redirects file. */
export function redirectSources(text) {
  return new Set(
    String(text || "")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => l.split(/\s+/)[0])
      .filter((src) => !src.includes(":") && !src.includes("*"))
      .flatMap((src) => [src, src.endsWith("/") ? src.slice(0, -1) : src + "/"]),
  );
}

export function urlset(entries) {
  const body = entries
    .map((e) => `  <url><loc>${esc(e.loc)}</loc>${e.lastmod ? `<lastmod>${esc(e.lastmod)}</lastmod>` : ""}</url>`)
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export function newsUrlset(entries, publicationName) {
  const body = entries
    .map(
      (e) =>
        `  <url><loc>${esc(e.loc)}</loc><news:news><news:publication><news:name>${esc(publicationName)}</news:name><news:language>en</news:language></news:publication><news:publication_date>${esc(e.published)}</news:publication_date><news:title>${esc(e.title || "")}</news:title></news:news></url>`,
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">\n${body}\n</urlset>\n`;
}

export function sitemapIndex(locs, now) {
  const body = locs.map((l) => `  <sitemap><loc>${esc(l)}</loc><lastmod>${now}</lastmod></sitemap>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`;
}

/**
 * Groups indexable pages into sitemaps.
 * pages: [{ pathname, html }]; markets: Set of market slugs; brandFor(slug) → "GoDoDaytona".
 */
export function buildSitemaps({ pages, markets, redirects, now = new Date(), eventsMarkets = [], brandFor }) {
  const groups = new Map(); // key: market slug or "network"
  const news = new Map();
  for (const { pathname, html } of pages) {
    const path = "/" + String(pathname).replace(/^\/+/, "");
    if (EXCLUDE.some((re) => re.test(path)) || redirects.has(path)) continue;
    const info = readPage(html);
    if (info.noindex) continue;
    // A page whose canonical points elsewhere is a duplicate: list the canonical, not it.
    const loc = info.canonical?.startsWith(SITE_URL) ? info.canonical : SITE_URL + path;
    if (info.canonical && info.canonical !== SITE_URL + path && info.canonical.startsWith(SITE_URL)) continue;
    const first = path.split("/").filter(Boolean)[0];
    const key = first && markets.has(first) ? first : "network";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ loc, lastmod: info.lastmod });
    if (key !== "network" && info.isNews && info.published && now - new Date(info.published) <= NEWS_WINDOW_MS) {
      if (!news.has(key)) news.set(key, []);
      news.get(key).push({ loc, published: info.published, title: info.title });
    }
  }
  const files = {};
  const index = [];
  for (const [key, entries] of [...groups].sort()) {
    entries.sort((a, b) => a.loc.localeCompare(b.loc));
    const file = key === "network" ? "sitemap-network.xml" : `${key}/sitemap.xml`;
    files[file] = urlset(entries);
    index.push(`${SITE_URL}/${file}`);
  }
  for (const key of [...markets].sort()) {
    const entries = news.get(key) ?? [];
    if (!groups.has(key)) continue;
    files[`${key}/news-sitemap.xml`] = newsUrlset(entries, brandFor(key));
    if (entries.length) index.push(`${SITE_URL}/${key}/news-sitemap.xml`);
  }
  for (const m of eventsMarkets) index.push(`${SITE_URL}/${m}/events/sitemap.xml`);
  files["sitemap-index.xml"] = sitemapIndex(index, now.toISOString().slice(0, 10));
  return files;
}

export default function seoFiles({ markets, brandFor }) {
  return {
    name: "seo-files",
    hooks: {
      "astro:build:done": async ({ dir, pages }) => {
        const out = fileURLToPath(dir);
        const redirectsFile = join(out, "_redirects");
        const redirects = redirectSources(existsSync(redirectsFile) ? await readFile(redirectsFile, "utf-8") : "");

        const loaded = [];
        for (const { pathname } of pages) {
          const file = join(out, pathname, "index.html");
          if (!pathname.endsWith(".xml") && existsSync(file)) loaded.push({ pathname: "/" + pathname, html: await readFile(file, "utf-8") });
        }
        const eventsMarkets = String(process.env.EVENTS_SITEMAP_MARKETS || "")
          .split(",").map((s) => s.trim()).filter((s) => markets.has(s));
        const files = buildSitemaps({ pages: loaded, markets, redirects, eventsMarkets, brandFor });
        for (const [name, xml] of Object.entries(files)) {
          const target = join(out, name);
          await mkdir(dirname(target), { recursive: true });
          await writeFile(target, xml, "utf-8");
        }
        console.log(`[seo-files] ${Object.keys(files).length} sitemap file(s) from ${loaded.length} page(s)`);

        if (!isProduction()) {
          await appendFile(join(out, "_headers"), `\n# Preview build (${process.env.CF_PAGES_BRANCH}): keep out of search\n/*\n  X-Robots-Tag: noindex, nofollow\n`, "utf-8");
          console.log("[seo-files] preview build: X-Robots-Tag noindex added to _headers");
        }
      },
    },
  };
}
