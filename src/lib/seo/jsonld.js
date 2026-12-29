/**
 * src/lib/seo/jsonld.js — schema.org builders. Each returns a plain object;
 * SeoHead.astro wraps them in one @graph. Only facts the content provides are
 * emitted: a missing field is left out, never invented.
 */
import { SITE_URL, NETWORK_NAME, LOGO_PATH, absoluteUrl, canonicalUrl, brandFor } from "./site.js";
import { getDisplayName } from "../cityConfigs.js";

export const ORG_ID = `${SITE_URL}/#organization`;

export function organization() {
  return {
    "@type": "NewsMediaOrganization",
    "@id": ORG_ID,
    name: NETWORK_NAME,
    url: `${SITE_URL}/`,
    logo: { "@type": "ImageObject", url: absoluteUrl(LOGO_PATH) },
  };
}

/** WebSite node for a market home (or the network home when market is null). */
export function website(market) {
  const url = market ? `${SITE_URL}/${market}/` : `${SITE_URL}/`;
  return {
    "@type": "WebSite",
    "@id": `${url}#website`,
    name: brandFor(market),
    url,
    publisher: { "@id": ORG_ID },
    ...(market ? { about: { "@type": "City", name: getDisplayName(market) } } : {}),
  };
}

/** items: [{ name, path }] from the top level down; the last is the current page. */
export function breadcrumbList(items) {
  const list = (items || []).filter((i) => i && i.name && i.path);
  if (list.length < 2) return null;
  return {
    "@type": "BreadcrumbList",
    itemListElement: list.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: canonicalUrl(it.path),
    })),
  };
}

const iso = (d) => {
  if (!d) return undefined;
  const t = d instanceof Date ? d : new Date(d);
  return Number.isNaN(t.getTime()) ? undefined : t.toISOString();
};

/**
 * Article or NewsArticle.
 * { news, headline, description, path, image, published, modified, authorName,
 *   authorPath, section, keywords, market }
 */
export function article(a) {
  const url = canonicalUrl(a.path);
  const node = {
    "@type": a.news ? "NewsArticle" : "Article",
    "@id": `${url}#article`,
    mainEntityOfPage: url,
    headline: String(a.headline || "").slice(0, 110),
    description: a.description || undefined,
    image: a.image ? [absoluteUrl(a.image)] : undefined,
    datePublished: iso(a.published),
    dateModified: iso(a.modified || a.published),
    articleSection: a.section || undefined,
    keywords: a.keywords?.length ? a.keywords.join(", ") : undefined,
    inLanguage: "en-US",
    isAccessibleForFree: true,
    publisher: { "@id": ORG_ID },
    author: a.authorName
      ? a.authorPath
        ? { "@type": "Person", name: a.authorName, url: canonicalUrl(a.authorPath) }
        : { "@type": "Person", name: a.authorName }
      : { "@id": ORG_ID },
    ...(a.market ? { contentLocation: { "@type": "City", name: getDisplayName(a.market) } } : {}),
  };
  return prune(node);
}

/** UTC calendar date "YYYY-MM-DD" (CMS event dates are date-only). */
const ymd = (d) => {
  const t = d instanceof Date ? d : new Date(d);
  return Number.isNaN(t.getTime()) ? undefined : t.toISOString().slice(0, 10);
};

/**
 * Event from a CMS listing (date-only dates).
 * { name, path, startDate, endDate, venue, address, lat, lng, description, image, ticketUrl, market }
 */
export function event(e) {
  const url = canonicalUrl(e.path);
  const place = prune({
    "@type": "Place",
    name: e.venue || undefined,
    address: e.address
      ? { "@type": "PostalAddress", streetAddress: e.address, addressCountry: "US" }
      : undefined,
    geo: typeof e.lat === "number" && typeof e.lng === "number" ? { "@type": "GeoCoordinates", latitude: e.lat, longitude: e.lng } : undefined,
  });
  return prune({
    "@type": "Event",
    "@id": `${url}#event`,
    name: e.name,
    url,
    startDate: ymd(e.startDate),
    endDate: e.endDate ? ymd(e.endDate) : undefined,
    eventStatus: "https://schema.org/EventScheduled",
    eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
    location: place.name || place.address ? place : undefined,
    description: e.description || undefined,
    image: e.image ? [absoluteUrl(e.image)] : undefined,
    // No organizer: GoDoCity lists events, it doesn't run them, and the CMS
    // has no organizer field. No availability either: we can't know it.
    offers: e.ticketUrl ? { "@type": "Offer", url: e.ticketUrl } : undefined,
  });
}

/** Wraps nodes in one @graph; drops nulls. */
export function graph(nodes) {
  const list = (nodes || []).filter(Boolean);
  if (!list.length) return null;
  return { "@context": "https://schema.org", "@graph": list };
}

/** JSON for a <script type="application/ld+json">, safe against "</script>". */
export function serialize(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function prune(o) {
  for (const k of Object.keys(o)) if (o[k] === undefined || o[k] === "") delete o[k];
  return o;
}
