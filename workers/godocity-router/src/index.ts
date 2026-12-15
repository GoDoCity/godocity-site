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
 *   everything else (posts, guides, CMS events at /<market>/events/<slug>/,
 *   JSON feeds, /api/* forms, sitemap-index.xml, robots.txt) → godocity-site
 *
 * <market> must be listed in EVENT_MARKETS ("daytona" today); other markets'
 * /events/ pages stay on godocity-site. A new market is one variable change.
 *
 * Safety:
 *  - The events origin answers through the Worker with fetch(..., {redirect:
 *    "manual"}); any Location pointing at the origin host is rewritten to
 *    godocity.com, so readers never land on a *.pages.dev URL.
 *  - The origin's own X-Robots-Tag (it noindexes direct, non-godocity access)
 *    is removed on routed pages; /api/* keeps it.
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
}

export type Route = { to: "events"; kind: "feed" | "submit" | "event" | "sitemap" | "asset" | "api" } | { to: "site" };

const SLUG = "[a-z0-9-]+";

export function route(pathname: string, markets: Set<string>): Route {
  if (pathname.startsWith("/_ev/")) return { to: "events", kind: "asset" };
  if (pathname === "/api/newsletter") return { to: "events", kind: "api" };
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

async function toEvents(request: Request, env: Env, r: Extract<Route, { to: "events" }>): Promise<Response> {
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
  if (r.kind !== "api") out.headers.delete("x-robots-tag");
  out.headers.set("x-godo-origin", "events");
  return out;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const r = route(url.pathname, parseMarkets(env.EVENT_MARKETS));
    if (r.to === "site" || !env.EVENTS_ORIGIN) return fetch(request);
    try {
      const res = await toEvents(request, env, r);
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
