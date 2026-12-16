/**
 * godocity-router — one public host, two Pages origins.
 *
 * Runs on the godocity.com zone (route godocity.com/*, added only with
 * approval). It forwards a short allowlist of event paths to the godoevents-site
 * Pages project and passes every other request to godocity.com's own origin
 * (the godocity-site Pages project) untouched. Readers and search engines see
 * only https://godocity.com.
 *
 *   /<market>/events/                        live feed         → events origin
 *   /<market>/events/submit/                 free-listing form → events origin
 *   /<market>/events/e/<id>[-<slug>]/         engine event page → events origin
 *   /<market>/events/sitemap.xml             events sitemap    → events origin
 *   /_ev/*                                   feed assets       → events origin
 *   /api/newsletter                          feed sign-up      → events origin
 *   /events/<id>                             legacy detail URL → events origin (it 301s)
 *   /events, /events/                        legacy feed URL   → 301 /<first market>/events/
 *
 * Reader engagement (linked from every newsletter edition; must keep working
 * for old editions once godoevents-site.pages.dev redirects here):
 *   /trivia/<id>/                            trivia answer     → events origin
 *   /poll/<id>?c=<n>                         "Asked" poll      → events origin
 *   /pulse/?e=<edition>&r=<n>                reader rating     → events origin
 *   /api/poll/*, /api/pulse/*                their votes       → events origin
 *   /images/pulse/*, /images/wx/*, /images/newsletter-*   email + page images → events origin
 *   ENGAGEMENT_PREFIXES (variable)           future games etc. → events origin
 *
 *   everything else (posts, guides, /daytona/games/, CMS events at
 *   /<market>/events/<slug>/, JSON feeds, /api/* forms, sitemap-index.xml,
 *   robots.txt, every other /images/*) → godocity-site
 *
 * <market> must be listed in EVENT_MARKETS ("daytona" today); other markets'
 * /events/ pages stay on godocity-site. A new market is one variable change;
 * a new engagement page on godoevents-site is one ENGAGEMENT_PREFIXES entry
 * (for example "/play/") plus a row in the README validation table.
 *
 * Safety:
 *  - The events origin answers through the Worker with fetch(..., {redirect:
 *    "manual"}); any Location pointing at the origin host is rewritten to
 *    godocity.com, so readers never land on a *.pages.dev URL.
 *  - The origin decides indexing: X-Forwarded-Host tells it the public host,
 *    and its X-Robots-Tag (noindex on /api/*, /poll/*, /pulse/*) passes
 *    through unchanged.
 *  - If the events origin is unreachable or answers 5xx on the feed path, the
 *    request falls through to godocity-site, which still has a static feed.
 *  - X-Forwarded-Host: godocity.com tells the origin which public host it is
 *    serving (for canonical URLs, analytics and redirect decisions).
 */

export interface Env {
  /** Base URL of the events Pages project, e.g. https://events-origin.godocity.com */
  EVENTS_ORIGIN: string;
  /** Comma-separated market slugs whose /events/ pages come from the events origin. */
  EVENT_MARKETS: string;
  /** Public host, default godocity.com. */
  PUBLIC_HOST?: string;
  /** Extra comma-separated path prefixes served by the events origin, e.g. "/play/". */
  ENGAGEMENT_PREFIXES?: string;
}

export type Route =
  | { to: "events"; kind: "feed" | "submit" | "event" | "sitemap" | "asset" | "api" | "legacy" | "engagement" }
  | { to: "redirect"; location: string }
  | { to: "site" };

/** Engagement pages, their APIs and their images on the events origin. */
const ENGAGEMENT = [/^\/trivia\/[^/]+\/?$/, /^\/poll\/[^/]+\/?$/, /^\/pulse\/?$/];
const ENGAGEMENT_API = /^\/api\/(poll|pulse)\/[a-z-]+$/;
const EVENTS_IMAGES = /^\/images\/(pulse\/|wx\/|newsletter-)/;

/** Parses ENGAGEMENT_PREFIXES; keeps only "/name/" prefixes, never "/" or a core site path. */
export function parsePrefixes(value: string | undefined): string[] {
  const reserved = /^\/(api|admin|images|_astro|_ev)\//;
  return String(value ?? "")
    .split(",")
    .map((p) => p.trim().toLowerCase())
    .filter((p) => /^\/[a-z0-9-]+\/$/.test(p) && !reserved.test(p));
}

const SLUG = "[a-z0-9-]+";

export function route(pathname: string, markets: Set<string>, prefixes: string[] = []): Route {
  if (pathname.startsWith("/_ev/") || EVENTS_IMAGES.test(pathname)) return { to: "events", kind: "asset" };
  if (pathname === "/api/newsletter" || ENGAGEMENT_API.test(pathname)) return { to: "events", kind: "api" };
  if (ENGAGEMENT.some((re) => re.test(pathname))) return { to: "events", kind: "engagement" };
  if (prefixes.some((p) => pathname.startsWith(p) || pathname === p.slice(0, -1))) return { to: "events", kind: "engagement" };
  if (/^\/events\/?$/.test(pathname)) {
    const first = [...markets][0];
    return first ? { to: "redirect", location: `/${first}/events/` } : { to: "site" };
  }
  if (/^\/events\/\d+\/?$/.test(pathname)) return { to: "events", kind: "legacy" };
  const m = pathname.match(new RegExp(`^/(${SLUG})/events(/.*)?$`));
  if (!m || !markets.has(m[1])) return { to: "site" };
  const rest = m[2] ?? "";
  if (rest === "" || rest === "/") return { to: "events", kind: "feed" };
  if (/^\/submit\/?$/.test(rest)) return { to: "events", kind: "submit" };
  if (/^\/sitemap\.xml$/.test(rest)) return { to: "events", kind: "sitemap" };
  if (new RegExp(`^/e/\\d+(?:-${SLUG})?/?$`).test(rest)) return { to: "events", kind: "event" };
  return { to: "site" }; // CMS event pages (/daytona/events/<slug>/) and anything unknown
}

export function parseMarkets(value: string | undefined): Set<string> {
  return new Set(String(value ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean));
}

/** Rewrites a Location that points at the origin host to the public host. */
export function publicLocation(location: string | null, originBase: string, publicHost: string, requestUrl: string): string | null {
  if (!location) return location;
  const origin = new URL(originBase);
  const target = new URL(location, origin);
  if (target.host !== origin.host) return location;
  const pub = new URL(requestUrl);
  pub.host = publicHost;
  pub.protocol = "https:";
  pub.pathname = target.pathname;
  pub.search = target.search;
  pub.hash = "";
  return pub.toString();
}

async function toEvents(request: Request, env: Env): Promise<Response> {
  const publicHost = env.PUBLIC_HOST || "godocity.com";
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, env.EVENTS_ORIGIN);
  const headers = new Headers(request.headers);
  headers.set("X-Forwarded-Host", publicHost);
  headers.set("X-Forwarded-Proto", "https");
  headers.delete("host");
  const init: RequestInit = {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  };
  const res = await fetch(target.toString(), init);
  const out = new Response(res.body, res);
  const loc = publicLocation(res.headers.get("location"), env.EVENTS_ORIGIN, publicHost, request.url);
  if (loc) out.headers.set("location", loc);
  out.headers.set("x-godo-origin", "events");
  return out;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const r = route(url.pathname, parseMarkets(env.EVENT_MARKETS), parsePrefixes(env.ENGAGEMENT_PREFIXES));
    if (r.to === "redirect") {
      return new Response(null, { status: 301, headers: { location: new URL(r.location + url.search, url).toString() } });
    }
    if (r.to === "site" || !env.EVENTS_ORIGIN) return fetch(request);
    try {
      const res = await toEvents(request, env);
      if (res.status >= 500 && r.kind === "feed" && request.method === "GET") return fetch(request);
      return res;
    } catch {
      if (r.kind === "feed" && request.method === "GET") return fetch(request);
      return new Response("Temporarily unavailable. Please try again in a moment.", {
        status: 502,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
      });
    }
  },
};
