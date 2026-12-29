/**
 * src/lib/seo/breadcrumbs.js — default breadcrumb trail from a page's path:
 * Market home › Section › Page. A middle crumb is added only when that section
 * has a real listing page, so no breadcrumb links to a 404.
 */
import { CITY_CONFIGS } from "../cityConfigs.js";
import { brandFor, canonicalPath } from "./site.js";

const SECTION_LABELS = {
  posts: "News",
  guides: "Guides",
  diy: "DIY",
  "the-find": "The Find",
  events: "Events",
  topics: "Topics",
  topic: "Topics",
  legal: "Legal",
  advertise: "Advertise",
  journalists: "Journalists",
};

/** Listing pages that exist, as "<market>/<section>"; "*" = every market. */
const LISTINGS = new Set([
  "daytona/posts", "daytona/guides", "daytona/topics", "daytona/legal", "daytona/advertise",
  "*/diy", "*/the-find", "*/events",
]);

const hasListing = (market, section) => LISTINGS.has(`${market}/${section}`) || LISTINGS.has(`*/${section}`);

/** [{name, path}] for BreadcrumbList; [] for home pages. */
export function autoBreadcrumbs(pathname, pageName) {
  const path = canonicalPath(pathname);
  const parts = path.split("/").filter(Boolean);
  if (!parts.length) return [];
  const market = CITY_CONFIGS[parts[0]] ? parts[0] : null;
  const crumbs = [];
  if (market) {
    if (parts.length === 1) return [];
    crumbs.push({ name: brandFor(market), path: `/${market}/` });
    const section = parts[1];
    if (parts.length > 2 && SECTION_LABELS[section] && hasListing(market, section)) {
      crumbs.push({ name: SECTION_LABELS[section], path: `/${market}/${section === "topic" ? "topics" : section}/` });
    }
  } else {
    crumbs.push({ name: brandFor(null), path: "/" });
  }
  crumbs.push({ name: pageName || parts.at(-1), path });
  return crumbs;
}

/** "We Three Kings | GoDoDaytona" → "We Three Kings". */
export function pageNameFromTitle(title) {
  return String(title || "").split(/\s[|—–]\s/)[0].trim();
}
