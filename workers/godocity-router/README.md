# godocity-router

Serves the events pages under `https://godocity.com/<market>/events/…` and the
newsletter's reader-engagement pages (trivia, "Asked" polls, reader ratings,
future games) from the godoevents-site Pages project, and everything else from
godocity-site. Routing
rules and safety notes are at the top of `src/index.ts`.

Status: **not deployed, no route.** Each step below needs the owner's approval.

## Test

    node --test workers/godocity-router/test/router.test.ts
    cd workers/godocity-router && npx wrangler deploy --dry-run

## Engagement pages and historical newsletter links

Every past edition links to `https://godoevents-site.pages.dev/…`. Those links
must keep working after that host redirects to godocity.com, with the path and
query string kept (`?e=<edition>&r=<n>`, `?c=<n>`, UTM tags).

| Linked from editions | Served at | Indexing |
| --- | --- | --- |
| `/trivia/<id>/` | events origin | indexable (answer + fact) |
| `/poll/<id>?c=<n>` + `POST /api/poll/vote` | events origin | `noindex, follow` |
| `/pulse/?e=<edition>&r=<n>` + `POST /api/pulse/vote`, `/api/pulse/comment` | events origin | `noindex, follow` |
| `/events/<id>` | events origin (301 to the canonical detail URL) | n/a |
| `/events/`, `/<market>/events/` | Worker 301 / events origin | indexable feed |
| `/images/pulse/*`, `/images/wx/*`, `/images/newsletter-*` (email images) | events origin | n/a |

A new game or engagement page on godoevents-site: add its prefix to
`ENGAGEMENT_PREFIXES` (for example `/play/`), add a row above and to the
validation table. Never a prefix godocity-site already uses
(`/daytona/games/` is godocity-site's).

### Preconditions (all before any pages.dev redirect)

1. **A non-redirecting origin host.** Once `godoevents-site.pages.dev` redirects to
   godocity.com, the Worker cannot fetch from it (it would loop). Give the
   events Pages project a custom domain such as `events-origin.godocity.com`
   (noindexed, proxied) and set `EVENTS_ORIGIN` to it. DNS change: needs approval.
2. **Assets off `/_astro/`.** Both sites use `/_astro/`; routed pages would load
   godocity-site's CSS/JS and break. The events release moves godoevents-site's
   build assets to `/_ev/` (Astro `build.assets`).
3. **The pages.dev redirect keeps path and query** and is a 301 for GET. Email
   images may also be served straight from pages.dev indefinitely instead; either
   way they must load in old editions (check one 2026 edition in Gmail and
   Outlook after the switch).
4. **Voter cookies** (`gd_voter`, `gd_poll_*`, `gd_pulse_*`) are host-only, so a
   reader who voted on pages.dev starts fresh on godocity.com. The reader-rating
   voter key falls back to a salted IP + User-Agent hash, so a repeat tap
   usually updates the same vote. Accepted; noted for reporting.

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
| `/trivia/<id>/` from an old edition (pages.dev link) | 301 → godocity.com same path, 200, styled, links work |
| `/poll/<id>?c=2` (old edition link) | vote recorded, results shown, `X-Robots-Tag: noindex, follow` |
| `/pulse/?e=<edition>&r=4` (old edition link) | rating recorded; comment form posts and thanks |
| `/pulse/?e=…` with JavaScript off | no-JS form POST → 303 back to `/pulse/` on godocity.com |
| `/events/<id>` (old edition event link) | 301 → `/daytona/events/e/<id>-<slug>/` on godocity.com |
| Email images in an old edition (`/images/newsletter-banner.png`, `/images/pulse/3.png`, `/images/wx/*.png`) | load in Gmail and Outlook |
| UTM tags on any of the above | survive every redirect hop (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`) |
| `/daytona/games/` | from godocity-site |
