# godocity-router

Serves the events pages under `https://godocity.com/<market>/events/…` from the
godoevents-site Pages project, and everything else from godocity-site. Routing
rules and safety notes are at the top of `src/index.ts`.

Status: **not deployed, no route.** Each step below needs the owner's approval.

## Test

    node --test workers/godocity-router/test/router.test.ts
    cd workers/godocity-router && npx wrangler deploy --dry-run

## Before the route goes live (release 3)

Depends on the godoevents-site events release (new `/<market>/events/e/<id>-<slug>/`
detail path, assets under `/_ev/`, canonical tags), which follows Phase 1 PR #10.

1. Deploy the Worker with no route; attach a test route (for example
   `godocity.com/__router-test/*` with a path-stripping shim, or a staging
   subdomain) and check every row of the validation table.
2. Add the route `godocity.com/*`. In the same window, remove the two
   `/daytona/events` lines from `public/_redirects` and push godocity-site.
3. Re-run the validation table against `https://godocity.com`.

Rollback: remove the route in the dashboard (instant), restore the two
`_redirects` lines.

## Validation table (run before any permanent redirect is enabled)

| Check | Expect |
| --- | --- |
| `/daytona/events/` | 200, events feed, canonical `https://godocity.com/daytona/events/`, no `X-Robots-Tag` |
| `/daytona/events` | 301 → `https://godocity.com/daytona/events/` (never a pages.dev URL) |
| `/daytona/events/e/<id>-<slug>/` | 200, Event JSON-LD, canonical to itself |
| `/daytona/events/e/<id>-<old-slug>/`, `/events/<id>` | 301 → current slug on godocity.com |
| `/daytona/events/sitemap.xml` | 200 `application/xml`, only upcoming events |
| Feed CSS/JS/images (`/_ev/…`) | 200 from the events origin; no 404 in the browser console |
| Feed sign-up form | POST `/api/newsletter` → 200 `{ok:true}`; address appears in MailerLite group 204602202213320428 (test address, then delete it) |
| Free-listing form `/daytona/events/submit/` | same as above, source `event-submit` |
| `/daytona/`, a post, a guide, a DIY page | 200 from godocity-site, unchanged |
| CMS event `/daytona/events/<slug>/` | 200 from godocity-site |
| `/daytona/events.json`, `/daytona/posts.json`, `/daytona/newsletter-blocks.json` | 200 `application/json` (newsletter + feed callers) |
| `/api/subscribe`, `/api/advertise-inquiry`, `/api/submit-tip` | answer as before (POST with an invalid email → 400) |
| `/admin/` (Sveltia) | loads; login works |
| `/robots.txt`, `/sitemap-index.xml` | from godocity-site |
| `/asheville/events/` | from godocity-site (market not in `EVENT_MARKETS`) |
