// node --test tests/seo.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { canonicalPath, canonicalUrl, absoluteUrl, clampDescription, isGenericDescription, marketFromPath, brandFor, isNewsCategory } from "../src/lib/seo/site.js";
import { autoBreadcrumbs, pageNameFromTitle } from "../src/lib/seo/breadcrumbs.js";
import { event, article, serialize } from "../src/lib/seo/jsonld.js";
import { buildSitemaps, redirectSources, readPage, isProduction } from "../src/integrations/seo-files.mjs";

test("canonical URLs: one host, trailing slash, no query", () => {
  assert.equal(canonicalUrl("/daytona/posts/x"), "https://godocity.com/daytona/posts/x/");
  assert.equal(canonicalUrl("/daytona/?utm_source=nl#top"), "https://godocity.com/daytona/");
  assert.equal(canonicalPath("/daytona/index.html"), "/daytona/");
  assert.equal(canonicalPath("/sitemap-index.xml"), "/sitemap-index.xml");
  assert.equal(canonicalPath("//daytona//posts/"), "/daytona/posts/");
});

test("absolute image URLs", () => {
  assert.equal(absoluteUrl("/images/a b.png"), "https://godocity.com/images/a%20b.png");
  assert.equal(absoluteUrl("https://cdn.example/x.jpg"), "https://cdn.example/x.jpg");
  assert.equal(absoluteUrl(""), undefined);
});

test("descriptions are clamped and generic ones detected", () => {
  const d = clampDescription("**Bold** [link](https://x) " + "word ".repeat(60));
  assert.ok(d.length <= 156 && d.endsWith("…") && !d.includes("**") && !d.includes("](") );
  assert.ok(isGenericDescription("Good news for Daytona"));
  assert.ok(!isGenericDescription("The Bandshell's winter lineup is out."));
});

test("markets come from config, so a new city needs no SEO code", () => {
  assert.equal(marketFromPath("/asheville/diy/x/"), "asheville");
  assert.equal(marketFromPath("/diy/x/"), null);
  assert.equal(brandFor("daytona"), "GoDoDaytona");
  assert.equal(brandFor(null), "GoDoCity");
  assert.ok(isNewsCategory("City") && !isNewsCategory("Food"));
});

test("breadcrumbs only link to listing pages that exist", () => {
  assert.deepEqual(autoBreadcrumbs("/daytona/posts/x/", "X").map((c) => c.path), ["/daytona/", "/daytona/posts/", "/daytona/posts/x/"]);
  assert.deepEqual(autoBreadcrumbs("/asheville/guides/x/", "X").map((c) => c.path), ["/asheville/", "/asheville/guides/x/"]);
  assert.deepEqual(autoBreadcrumbs("/daytona/", "Home"), []);
  assert.equal(pageNameFromTitle("We Three Kings | GoDoDaytona"), "We Three Kings");
});

test("event JSON-LD: date-only dates, no invented organizer or availability", () => {
  const e = event({ name: "Show", path: "/daytona/events/show/", startDate: new Date("2026-12-18T00:00:00Z"), venue: "Bandshell", ticketUrl: "https://t.example/1", market: "daytona" });
  assert.equal(e.startDate, "2026-12-18");
  assert.equal(e.organizer, undefined);
  assert.deepEqual(e.offers, { "@type": "Offer", url: "https://t.example/1" });
  assert.equal(e.endDate, undefined);
});

test("article JSON-LD uses NewsArticle only when asked and falls back to the org as author", () => {
  const a = article({ news: true, headline: "H", path: "/daytona/posts/h/", published: "2026-12-01" });
  assert.equal(a["@type"], "NewsArticle");
  assert.equal(a.author["@id"], "https://godocity.com/#organization");
  assert.ok(!serialize({ x: "</script>" }).includes("</script>"));
});

const page = (path, { robots = "index, follow", canonical, news = false, published } = {}) => ({
  pathname: path,
  html: `<title>T | GoDoDaytona</title><meta name="robots" content="${robots}"><link rel="canonical" href="${canonical ?? "https://godocity.com" + path}">${published ? `<meta property="article:published_time" content="${published}">` : ""}<script type="application/ld+json">{"@graph":[{"@type":"${news ? "NewsArticle" : "Article"}"}]}</script>`,
});

test("sitemaps: per market, skip noindex/redirects/admin, news window 48h", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  const files = buildSitemaps({
    now,
    markets: new Set(["daytona", "asheville"]),
    redirects: redirectSources("/daytona/old/ /daytona/posts/old/ 301\n/:city/diy/repair /:city/diy/maintain/ 301"),
    brandFor,
    eventsMarkets: ["daytona"],
    pages: [
      page("/daytona/posts/a/", { news: true, published: "2026-12-15T08:00:00Z" }),
      page("/daytona/posts/b/", { news: true, published: "2026-12-01T08:00:00Z" }),
      page("/daytona/old/"),
      page("/daytona/advertise/thanks/", { robots: "noindex, nofollow" }),
      page("/admin/deploy/"),
      page("/404/"),
      page("/diy/x/"),
      page("/asheville/"),
      page("/daytona/dupe/", { canonical: "https://godocity.com/daytona/posts/a/" }),
    ],
  });
  assert.match(files["daytona/sitemap.xml"], /posts\/a\//);
  assert.doesNotMatch(files["daytona/sitemap.xml"], /old|thanks|dupe/);
  assert.match(files["sitemap-network.xml"], /\/diy\/x\//);
  assert.doesNotMatch(files["sitemap-network.xml"], /admin|404/);
  assert.match(files["daytona/news-sitemap.xml"], /posts\/a\//);
  assert.doesNotMatch(files["daytona/news-sitemap.xml"], /posts\/b\//);
  assert.match(files["sitemap-index.xml"], /daytona\/events\/sitemap\.xml/);
  assert.match(files["sitemap-index.xml"], /daytona\/news-sitemap\.xml/);
  assert.doesNotMatch(files["sitemap-index.xml"], /asheville\/news-sitemap/);
});

test("preview detection", () => {
  assert.equal(isProduction({ CF_PAGES_BRANCH: "main" }), true);
  assert.equal(isProduction({ CF_PAGES_BRANCH: "feat-x" }), false);
  assert.equal(isProduction({}), true);
  assert.equal(readPage('<meta name="robots" content="noindex, nofollow">').noindex, true);
});
