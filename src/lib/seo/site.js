/**
 * src/lib/seo/site.js — one place for the canonical host, URL rules and
 * per-market search defaults. Every head tag, sitemap and JSON-LD block reads
 * from here, so a new market needs only its cityConfigs.js entry (plus,
 * optionally, a MARKET_SEO line below).
 *
 * Rules:
 *  - Canonical host is https://godocity.com, whatever host served the build
 *    (godocity-site.pages.dev, previews, localhost).
 *  - Canonical paths end in "/" (astro.config trailingSlash: "always"), except
 *    files such as /sitemap-index.xml.
 *  - Query strings and fragments never appear in a canonical URL.
 */
import { CITY_CONFIGS, getShortName, getDisplayName } from "../cityConfigs.js";

export const SITE_URL = "https://godocity.com";
export const NETWORK_NAME = "GoDoCity";
export const LOGO_PATH = "/images/godo-blueprint-h.png";
export const DEFAULT_SHARE_IMAGE = "/images/godo-blueprint-h.png";

/**
 * Optional per-market search defaults. A market missing here falls back to
 * "GoDo<ShortName>" and a generic description.
 */
export const MARKET_SEO = {
  daytona: {
    description:
      "Local news, live events and things to do in Daytona Beach, Ormond Beach, Port Orange and New Smyrna Beach, from GoDoDaytona.",
    shareImage: "/images/daytona-guide-hero.png",
  },
};

/** True only for the production build (Cloudflare Pages branch "main"). */
export function isProductionBuild() {
  const branch = process.env.CF_PAGES_BRANCH;
  if (branch) return branch === "main";
  // Local `astro build` / dev: treat as production so output matches what ships.
  return true;
}

/** Market slug from a path ("/daytona/posts/x/" → "daytona"), or null. */
export function marketFromPath(pathname) {
  const first = String(pathname || "/").split("/").filter(Boolean)[0];
  return first && CITY_CONFIGS[first] ? first : null;
}

/** "GoDoDaytona" for a market, "GoDoCity" for the network. */
export function brandFor(market) {
  return market ? `GoDo${getShortName(market)}` : NETWORK_NAME;
}

export function marketDescription(market) {
  if (!market) return "GoDoCity: local news, live events, guides and things to do, city by city.";
  return (
    MARKET_SEO[market]?.description ??
    `Local news, live events and things to do in ${getDisplayName(market)}, from ${brandFor(market)}.`
  );
}

export function marketShareImage(market) {
  return (market && MARKET_SEO[market]?.shareImage) || DEFAULT_SHARE_IMAGE;
}

/** Canonical path: leading slash, trailing slash on pages, no query/hash, no index.html. */
export function canonicalPath(pathname) {
  let p = String(pathname || "/").split(/[?#]/)[0];
  if (!p.startsWith("/")) p = "/" + p;
  p = p.replace(/\/index\.html?$/i, "/").replace(/\/{2,}/g, "/");
  const last = p.split("/").pop();
  if (last && !last.includes(".") && !p.endsWith("/")) p += "/";
  return p;
}

export function canonicalUrl(pathname) {
  return SITE_URL + canonicalPath(pathname);
}

/** Absolute URL for an image or link; leaves full URLs alone. */
export function absoluteUrl(src) {
  if (!src) return undefined;
  const s = String(src).trim();
  if (/^https?:\/\//i.test(s)) return s;
  return SITE_URL + encodeURI(s.startsWith("/") ? s : "/" + s);
}

/** Meta description: collapsed whitespace, markdown stripped, at most ~155 chars on a word boundary. */
export function clampDescription(text, max = 155) {
  if (!text) return "";
  const plain = String(text)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#*_>`~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (plain.length <= max) return plain;
  const cut = plain.slice(0, max - 1);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 30)).replace(/[,;:.\s]+$/, "") + "…";
}

/** Descriptions that say nothing about the page; replaced by a better fallback. */
export function isGenericDescription(text) {
  return !text || /^good news (for )?[a-z .]+!?$/i.test(String(text).trim()) || /^GoDoCity – multi-city/i.test(String(text));
}

/** Categories reported as NewsArticle; everything else editorial is Article. */
const NEWS_CATEGORIES = new Set(["city", "business", "sports", "real estate", "events", "news", "government", "weather", "public safety"]);
export function isNewsCategory(category) {
  return NEWS_CATEGORIES.has(String(category || "").trim().toLowerCase());
}
