# Public submissions: setup, recovery and retention

Every public form stores its submission in Supabase **first**, then emails a
notification through Resend. If the email fails, the row is flagged and can be
re-sent later. A visitor sees an error only when **both** storage and email fail.

| Form | Page | Function | Table | Notification goes to |
|---|---|---|---|---|
| Advertising / Founding Partner | `/daytona/advertise/` | `functions/api/advertise-inquiry.js` | `advertise_inquiries` | `ADVERTISE_INQUIRY_TO` → **sales@godocity.com** |
| Event submission | `/submit-event/` | `functions/api/submit.js` | `event_submissions` | `EVENTS_NOTIFY_TO` → `NOTIFY_TO` → **daytona@godocity.com** |
| Community tip | `/<city>/connect/` | `functions/api/submit-tip.js` | `community_tips` | `TIPS_NOTIFY_TO` → `NOTIFY_TO` → **daytona@godocity.com** |
| Vibe Board | `/<city>/vibe/` | `functions/api/vibe-submit.js` | `vibe_posts` (existing) | `VIBE_NOTIFY_TO` → `NOTIFY_TO` → city `contactEmail` (**daytona@godocity.com**) |

The shared rules live in `functions/_lib/submissions.js`, and the addresses and
email content live in `functions/_lib/notifications.js`.

---

## Step 1: Supabase (run the SQL once)

1. Open Supabase Dashboard, pick the project godocity-site uses (the one with
   `vibe_posts`), then go to **SQL Editor → New query**.
2. Paste the **entire** contents of [`public_submissions.sql`](public_submissions.sql) and click **Run**.
   - Section A creates `advertise_inquiries`.
   - Section B creates `event_submissions`.
   - Section C creates `community_tips`.
   - Section D adds notification-tracking columns to the existing `vibe_posts`.
     It only adds columns, and existing posts aren't touched.
   - Section E is read-only checks.
3. Check the two result grids from Section E:
   - `rls_enabled` = **true** for all four tables.
   - For the three new tables, only **service_role** has privileges. There
     should be no `anon` or `authenticated` rows.

The file is safe to re-run.

## Step 2: Resend (sending domain + API key)

1. Sign in at resend.com, go to **Domains → Add Domain**, and enter `godocity.com`.
2. Resend lists the DNS records to add. In **Cloudflare → godocity.com → DNS → Records**,
   add each one **exactly as Resend shows it**, with Proxy status **DNS only** (grey cloud).
   Typically these are:
   - **TXT** `resend._domainkey` (DKIM)
   - **MX** `send` (bounce handling)
   - **TXT** `send` (SPF for the `send.` subdomain)

   ⚠ **Do not edit the root `godocity.com` SPF record.** Resend's SPF lives on
   the `send.` subdomain, so the existing
   `v=spf1 include:_spf.mlsend.com include:_spf.mx.cloudflare.net ~all` stays as it is.
   If a second root `v=spf1` record were added, SPF would break for both MailerLite
   and Email Routing.
3. Click **Verify** in Resend and wait for the domain to show **Verified**.
4. Go to **API Keys → Create API Key**:
   - Permission: **Sending access**.
   - Domain: **godocity.com**.
   - Copy the key now; it's shown only once.
5. Recipients: `sales@godocity.com` and `daytona@godocity.com` are Cloudflare
   Email Routing addresses that already forward to your inbox, so nothing more
   is needed for them.
6. Optional: senders don't need an inbox, but Vibe Board emails have no
   Reply-To. Add an Email Routing rule for `notifications@godocity.com`, forwarding
   to your inbox, if you want replies to those to arrive rather than bounce.

The previous code sent from `onboarding@resend.dev`, which Resend only delivers
to the address that owns the Resend account. Every form now sends from a
godocity.com address, which is why step 2 is required.

## Step 3: Cloudflare Pages environment variables

Go to **Cloudflare Dashboard → Workers & Pages → godocity-site → Settings →
Variables and Secrets → Production**.

| Variable | Type | Required? | Value | Used by |
|---|---|---|---|---|
| `RESEND_API_KEY` | **Secret** | **Yes (new)** | the key from step 2.4 | all four forms, retry |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Yes (already set) | Supabase → Settings → API → service_role | all four forms, retry, Vibe admin |
| `SUPABASE_URL` *or* `PUBLIC_SUPABASE_URL` | Text | **Yes (check it's there)** | `https://<project>.supabase.co` | all four forms |
| `ADMIN_TOKEN` | Secret | Yes (already set) | long random string | retry endpoint, Vibe admin |
| `MAILERLITE_API_KEY` | Secret | Yes (already set) | — | tip and Vibe newsletter opt-in |
| `NOTIFY_FROM` | Text | Optional | default `GoDoCity <notifications@godocity.com>` | events, tips, Vibe (and ads if no ad sender) |
| `ADVERTISE_INQUIRY_FROM` | Text | Optional | default `GoDoCity Advertising <advertising@godocity.com>` | advertising |
| `ADVERTISE_INQUIRY_TO` | Text | Optional | default `sales@godocity.com` | advertising |
| `NOTIFY_TO` | Text | Optional | fallback for the next three | events, tips, Vibe |
| `EVENTS_NOTIFY_TO` | Text | Optional | default `daytona@godocity.com` | events |
| `TIPS_NOTIFY_TO` | Text | Optional | default `daytona@godocity.com` | tips |
| `VIBE_NOTIFY_TO` | Text | Optional | default: the city's `contactEmail` | Vibe Board |
| `MAILERLITE_GROUP_ID` | Text | Optional | default GoDoDaytona Subscribers | newsletter opt-in |

### Recipients per market

Every recipient is resolved for the submission's market (its city slug, such as
`daytona` or `asheville`). The first match wins:

1. **A market-specific variable:** the name plus `_<MARKET>` in capitals, for
   example `EVENTS_NOTIFY_TO_ASHEVILLE`, `ADVERTISE_INQUIRY_TO_DAYTONA` or
   `NOTIFY_TO_ASHEVILLE`.
2. **The general variable:** `EVENTS_NOTIFY_TO`, then `NOTIFY_TO`. (For ads,
   `ADVERTISE_INQUIRY_TO`.)
3. **The market's config:**
   - Ads use `salesEmail` in `src/lib/advertiseConfig.js`.
   - Events, tips and Vibe use `contactEmail` in `src/lib/cityConfigs.js`.
4. **Built-in default:** `sales@godocity.com` for ads, `daytona@godocity.com`
   for everything else.

To route a new market, add its `contactEmail` / `salesEmail` to the config, or
set one market-specific variable. Today only Daytona has a `contactEmail`, so
the other cities fall back to daytona@godocity.com. Note that setting a
**general** variable (step 2) routes every market without its own
market-specific variable, which takes priority over the market config.

The only new value you must add is `RESEND_API_KEY`. Leave the optional
variables unset to use the defaults. Every sender address must be `@godocity.com`,
the verified domain.

You can add the secret from a terminal instead. Run it from the `godocity-site`
folder, not `godoevents-site`, whose `.env` token breaks wrangler:

```powershell
npx wrangler pages secret put RESEND_API_KEY --project-name godocity-site
```

Pages applies variable changes **on the next deployment**, so redeploy (or push)
after setting them.

## Step 4: Confirm the configuration

Run this once the deploy is live. It needs your `ADMIN_TOKEN` and never returns
secret values:

```powershell
$h = @{ Authorization = "Bearer <ADMIN_TOKEN>" }
Invoke-RestMethod https://godocity-site.pages.dev/api/notifications-retry -Headers $h | ConvertTo-Json -Depth 5
```

Expected result:
- `resendKeySet: true` and `supabaseConfigured: true`.
- Each form shows its `from` address and a `to` address **per market**, with
  no `error`. An error such as "relation does not exist" means step 1 wasn't
  run against this project.
- This endpoint only ever returns counts, row ids, configured addresses and
  error text with any email address masked. It never returns secrets or
  submission content.

---

## End-to-end test (after steps 1–4)

| # | Do | Expect |
|---|---|---|
| 1 | Send the advertising form with a Founding Partner tier | Thanks page; email at sales@ with the tier in the subject; row in `advertise_inquiries` with `notify_status = sent` |
| 2 | Submit an event at `/submit-event/` | Success page; email at daytona@; row in `event_submissions`, `sent` |
| 3 | Send a tip at `/daytona/connect/` with the newsletter box ticked | Success panel; email at daytona@; row in `community_tips`, `newsletter_status = subscribed` |
| 4 | Post on `/daytona/vibe/` | Post pending in Vibe admin; email at daytona@; `vibe_posts.notify_status = sent` |
| 5 | Resubmit #2 identically | Success shown, **no** second row or email (duplicate suppression) |
| 5b | Resubmit #2 with one field changed (e.g. the description) | A **new** row and email: only identical resubmits are collapsed |
| 6 | Reply to email #1 | Reply goes to the address typed in the form |
| 7 | Failure drill: temporarily set `ADVERTISE_INQUIRY_TO` to an invalid address, redeploy, send #1 | Visitor still sees success; row has `notify_status = failed`; fix the variable, redeploy, run **Recovery** below; the email arrives and the row is `sent` |
| 8 | Post the same Vibe message twice, then 5+ different posts within an hour | The second copy isn't duplicated in the admin queue; the 6th post in the hour gets "try again a little later" |

Check the rows in **Supabase → Table Editor**. Because of RLS they're visible
only there or with the service role.

---

## Operational warnings

If a submission can't be saved to Supabase but its email does go out, it is
never silent. Two things happen:

- **In the email:** the subject starts with `[NOT SAVED]`, and a red banner
  says the email is the only copy. Keep that email.
- **In the logs:** an error is written tagged `[ops-warning]`. Find it in
  Cloudflare → Workers & Pages → godocity-site → the deployment →
  **Functions → Real-time logs**, searching for `ops-warning`.

`[ops-warning] LOST` means neither the save nor the email worked; the visitor
was shown an error and asked to email directly. An `[ops-warning]` about
`vibe_posts` missing `ip_hash`/`dedupe_key` means SQL Section D hasn't been
run yet. Posts are still saved in that case, just without the rate limit and
duplicate check.

## Recovery: failed notifications (no dashboard)

A row needs attention when `notify_status = 'failed'`, or when it has been
`'pending'` for more than 10 minutes (the request died midway). The retry
endpoint re-sends those rows, up to **5 attempts** per row. After that the row
stays `failed` for manual review.

```powershell
$h = @{ Authorization = "Bearer <ADMIN_TOKEN>" }
$u = "https://godocity-site.pages.dev/api/notifications-retry"

# 1. What's waiting? (awaitingRetry / needsReview per form)
Invoke-RestMethod $u -Headers $h | ConvertTo-Json -Depth 5

# 2. Dry run — lists the row ids that would be re-sent, sends nothing
Invoke-RestMethod "${u}?dry=1" -Method Post -Headers $h | ConvertTo-Json -Depth 5

# 3. Re-send (optionally one form: ?kind=advertise|event|tip|vibe, &limit=1–100, default 25)
Invoke-RestMethod $u -Method Post -Headers $h | ConvertTo-Json -Depth 5
```

When to run it: after fixing a Resend or DNS problem, and as a weekly check.
Each retry uses a fresh Resend idempotency key per attempt, so running it twice
at the same moment cannot double-send the same attempt. Vibe posts are retried
only while still awaiting moderation.

### Manual review (Supabase SQL Editor)

```sql
-- Everything that still hasn't been notified, newest first
select 'advertise' as form, id, created_at, notify_status, notify_attempts, notify_error from public.advertise_inquiries where notify_status in ('failed','pending')
union all
select 'event', id, created_at, notify_status, notify_attempts, notify_error from public.event_submissions where notify_status in ('failed','pending')
union all
select 'tip', id, created_at, notify_status, notify_attempts, notify_error from public.community_tips where notify_status in ('failed','pending')
union all
select 'vibe', id, created_at, notify_status, notify_attempts, notify_error from public.vibe_posts where notify_status in ('failed','pending')
order by created_at desc;

-- Give a row that hit the 5-attempt cap another round of retries
update public.event_submissions set notify_attempts = 0 where id = '<uuid>';

-- You handled it by hand (e.g. read it in Supabase) — stop retrying it
update public.event_submissions set notify_status = 'skipped' where id = '<uuid>';
```

Swap `event_submissions` for `advertise_inquiries`, `community_tips` or
`vibe_posts` as needed. The rows themselves are the record: opening a row in the
Table Editor shows the full submission even if no email was ever sent.

---

## Retention

Suggested policy. Nothing deletes data automatically. Run these by hand in the
SQL Editor, for example once a quarter:

```sql
-- Advertising leads: keep 24 months (business records)
delete from public.advertise_inquiries where created_at < now() - interval '24 months';

-- Event submissions: keep 12 months
delete from public.event_submissions where created_at < now() - interval '12 months';

-- Community tips: keep 12 months, except tips that became stories
delete from public.community_tips where created_at < now() - interval '12 months' and status <> 'published';

-- Spam marked by an editor: delete after 30 days
delete from public.advertise_inquiries where status = 'spam' and created_at < now() - interval '30 days';
delete from public.event_submissions   where status = 'spam' and created_at < now() - interval '30 days';
delete from public.community_tips      where status = 'spam' and created_at < now() - interval '30 days';
```

Vibe Board retention is unchanged by this work.

To mark a submission as handled, set its `status` column in the Table Editor:
- Ads: `contacted`, `won`, `lost` or `spam`.
- Events: `listed`, `declined` or `spam`.
- Tips: `reviewed`, `published`, `declined` or `spam`.

---

## Security model (for review)

- **Private by default.** Each of the three new tables has RLS on, no grants to
  `anon`/`authenticated`, and no policies. Only `service_role` (server-side
  Functions) can read or write them. `vibe_posts` keeps its existing
  column-limited public read of **approved** posts. The new `notify_*` columns
  aren't in that grant.
- **Secrets stay server-side.** Functions read secrets from `env`, and none
  are bundled into pages. The retry endpoint reports only whether a key is set.
- **Validation.** Required fields, lengths, email format, website URLs and ISO
  dates are checked server-side; enum values (budget, interests, Founding
  Partner tier) are checked against known lists. Control characters are
  stripped, and every value is HTML-escaped in the emails.
- **Spam controls** (all four forms):
  - Honeypot field and a minimum 3-second fill time; both are answered with a
    fake success, so bots learn nothing.
  - Same-origin check on `Origin`.
  - No links allowed in name fields.
  - Per-IP rate limit, stored as a salted hash:
    - advertising: 5 per hour
    - events: 10 per hour
    - tips: 5 per hour
    - Vibe Board: 5 per hour
  - The fill-time and same-origin checks apply to ads, events and tips. Vibe
    Board keeps its own honeypot.
- **Duplicates.** Only an **identical** resubmission within 24 hours is
  collapsed into the copy already stored. The fingerprint covers every field
  the visitor typed, so any edit counts as a new submission.
  - The earlier copy keeps its content and its own notification and retry.
  - The visitor sees success, and the log records
    `duplicate of <table> <id> accepted without a new row`.
  - If the first copy was never stored, the resubmit is accepted as new.
  - If the duplicate lookup itself fails, the submission is accepted.
- **Vibe Board** keeps its flow: validation, the honeypot, a pending row,
  editor approval, and MailerLite sign-up. A rate-limited or duplicate post
  creates no row and no newsletter sign-up, which the first copy already did.
