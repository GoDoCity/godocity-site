-- ════════════════════════════════════════════════════════════════════════════
-- supabase/public_submissions.sql
-- Retention + notification tracking for every public GoDoCity form.
--
-- WHERE : Supabase Dashboard → SQL Editor → New query, in the SAME project as
--         vibe_posts.sql (the one godocity-site's SUPABASE_SERVICE_ROLE_KEY
--         belongs to). Paste the whole file and press Run.
-- SAFE  : Re-runnable. Creates tables only if missing; never drops data.
-- ORDER : vibe_posts.sql must already have been applied (Section D alters it).
--
-- Trust model (all four tables):
--   • Rows are written only by Cloudflare Pages Functions using the
--     service-role key (functions/api/*). Nothing in the browser can read or
--     write them: RLS is on, anon/authenticated have no grants, and there are
--     no policies for them. (vibe_posts keeps its existing public read of
--     APPROVED posts' public columns — unchanged here.)
--   • From 2026-10-30 Supabase no longer auto-grants new public tables to the
--     Data API, so each new table explicitly grants service_role.
--   • The raw IP is never stored: ip_hash is a salted SHA-256 used only for
--     per-IP rate limiting. dedupe_key is a SHA-256 content fingerprint used to
--     accept a double-submit once.
--   • notify_status: pending → sent | failed. 'failed' (or 'pending' > 10 min)
--     rows are re-sent by POST /api/notifications-retry; after 5 attempts they
--     stay 'failed' for manual review. 'skipped' = deliberately not sent.
-- ════════════════════════════════════════════════════════════════════════════


-- ────────────────────────────────────────────────────────────────────────────
-- SECTION A — Advertising / Founding Partner inquiries  (/daytona/advertise/)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.advertise_inquiries (
  id                     uuid        primary key default gen_random_uuid(),
  created_at             timestamptz not null default now(),
  market                 text        not null check (char_length(market) <= 40),
  full_name              text        not null check (char_length(full_name) between 1 and 100),
  business_name          text        not null check (char_length(business_name) between 1 and 120),
  email                  text        not null check (char_length(email) <= 254),
  website                text                 check (char_length(website) <= 320),
  budget                 text                 check (char_length(budget) <= 20),
  interests              text[]      not null default '{}',
  founding_tier          text                 check (char_length(founding_tier) <= 40),
  status                 text        not null default 'new'
                                     check (status in ('new', 'contacted', 'won', 'lost', 'spam')),
  ip_hash                text                 check (char_length(ip_hash) = 64),
  user_agent             text                 check (char_length(user_agent) <= 300),
  dedupe_key             text                 check (char_length(dedupe_key) = 64),
  notify_status          text        not null default 'pending'
                                     check (notify_status in ('pending', 'sent', 'failed', 'skipped')),
  notify_attempts        integer     not null default 0 check (notify_attempts >= 0),
  notify_last_attempt_at timestamptz,
  notify_error           text,
  notified_at            timestamptz
);
create index if not exists advertise_inquiries_created_idx on public.advertise_inquiries (created_at desc);
create index if not exists advertise_inquiries_ip_idx      on public.advertise_inquiries (ip_hash, created_at desc);
create index if not exists advertise_inquiries_dedupe_idx  on public.advertise_inquiries (dedupe_key, created_at desc);
create index if not exists advertise_inquiries_notify_idx  on public.advertise_inquiries (notify_status, created_at)
  where notify_status in ('pending', 'failed');

alter table public.advertise_inquiries enable row level security;
revoke all on public.advertise_inquiries from anon, authenticated;
grant select, insert, update, delete on public.advertise_inquiries to service_role;


-- ────────────────────────────────────────────────────────────────────────────
-- SECTION B — Event submissions  (/submit-event/ → functions/api/submit.js)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.event_submissions (
  id                     uuid        primary key default gen_random_uuid(),
  created_at             timestamptz not null default now(),
  market                 text        not null default 'daytona' check (char_length(market) <= 40),
  title                  text        not null check (char_length(title) between 1 and 200),
  start_date             date        not null,
  end_date               date                 check (end_date is null or end_date >= start_date),
  category               text                 check (char_length(category) <= 60),
  venue                  text        not null check (char_length(venue) between 1 and 200),
  address                text                 check (char_length(address) <= 300),
  event_city             text        not null check (char_length(event_city) between 1 and 100),
  url                    text                 check (char_length(url) <= 320),
  description            text        not null check (char_length(description) between 1 and 5000),
  contact_name           text        not null check (char_length(contact_name) between 1 and 120),
  contact_email          text        not null check (char_length(contact_email) <= 254),
  contact_org            text                 check (char_length(contact_org) <= 200),
  status                 text        not null default 'new'
                                     check (status in ('new', 'listed', 'declined', 'spam')),
  ip_hash                text                 check (char_length(ip_hash) = 64),
  user_agent             text                 check (char_length(user_agent) <= 300),
  dedupe_key             text                 check (char_length(dedupe_key) = 64),
  notify_status          text        not null default 'pending'
                                     check (notify_status in ('pending', 'sent', 'failed', 'skipped')),
  notify_attempts        integer     not null default 0 check (notify_attempts >= 0),
  notify_last_attempt_at timestamptz,
  notify_error           text,
  notified_at            timestamptz
);
create index if not exists event_submissions_created_idx on public.event_submissions (created_at desc);
create index if not exists event_submissions_ip_idx      on public.event_submissions (ip_hash, created_at desc);
create index if not exists event_submissions_dedupe_idx  on public.event_submissions (dedupe_key, created_at desc);
create index if not exists event_submissions_notify_idx  on public.event_submissions (notify_status, created_at)
  where notify_status in ('pending', 'failed');

alter table public.event_submissions enable row level security;
revoke all on public.event_submissions from anon, authenticated;
grant select, insert, update, delete on public.event_submissions to service_role;


-- ────────────────────────────────────────────────────────────────────────────
-- SECTION C — Community news tips  (/<city>/connect/ → functions/api/submit-tip.js)
-- ────────────────────────────────────────────────────────────────────────────
create table if not exists public.community_tips (
  id                     uuid        primary key default gen_random_uuid(),
  created_at             timestamptz not null default now(),
  city                   text        not null check (char_length(city) <= 40),
  name                   text        not null check (char_length(name) between 1 and 80),
  email                  text        not null check (char_length(email) <= 254),
  subject                text        not null check (char_length(subject) between 1 and 120),
  story                  text        not null check (char_length(story) between 1 and 2000),
  newsletter_opt_in      boolean     not null default false,
  newsletter_status      text                 check (char_length(newsletter_status) <= 40),
  status                 text        not null default 'new'
                                     check (status in ('new', 'reviewed', 'published', 'declined', 'spam')),
  ip_hash                text                 check (char_length(ip_hash) = 64),
  user_agent             text                 check (char_length(user_agent) <= 300),
  dedupe_key             text                 check (char_length(dedupe_key) = 64),
  notify_status          text        not null default 'pending'
                                     check (notify_status in ('pending', 'sent', 'failed', 'skipped')),
  notify_attempts        integer     not null default 0 check (notify_attempts >= 0),
  notify_last_attempt_at timestamptz,
  notify_error           text,
  notified_at            timestamptz
);
create index if not exists community_tips_created_idx on public.community_tips (created_at desc);
create index if not exists community_tips_ip_idx      on public.community_tips (ip_hash, created_at desc);
create index if not exists community_tips_dedupe_idx  on public.community_tips (dedupe_key, created_at desc);
create index if not exists community_tips_notify_idx  on public.community_tips (notify_status, created_at)
  where notify_status in ('pending', 'failed');

alter table public.community_tips enable row level security;
revoke all on public.community_tips from anon, authenticated;
grant select, insert, update, delete on public.community_tips to service_role;


-- ────────────────────────────────────────────────────────────────────────────
-- SECTION D — Vibe Board: notification tracking, rate limit and duplicate
--   check columns on the EXISTING table.
--   Additive only. Existing rows get NULL notify_status, so the retry job
--   never emails about historical posts; new posts default to 'pending'.
--   The public SELECT grant on vibe_posts lists columns explicitly, so these
--   new columns (incl. ip_hash / dedupe_key) are NOT readable by anon.
-- ────────────────────────────────────────────────────────────────────────────
alter table public.vibe_posts add column if not exists notify_status          text;
alter table public.vibe_posts add column if not exists notify_attempts        integer not null default 0;
alter table public.vibe_posts add column if not exists notify_last_attempt_at timestamptz;
alter table public.vibe_posts add column if not exists notify_error           text;
alter table public.vibe_posts add column if not exists notified_at            timestamptz;
alter table public.vibe_posts add column if not exists ip_hash                text check (char_length(ip_hash) = 64);
alter table public.vibe_posts add column if not exists dedupe_key             text check (char_length(dedupe_key) = 64);
create index if not exists vibe_posts_ip_idx     on public.vibe_posts (ip_hash, created_at desc);
create index if not exists vibe_posts_dedupe_idx on public.vibe_posts (dedupe_key, created_at desc);
alter table public.vibe_posts alter column notify_status set default 'pending';

do $$ begin
  alter table public.vibe_posts add constraint vibe_posts_notify_status_check
    check (notify_status is null or notify_status in ('pending', 'sent', 'failed', 'skipped'));
exception when duplicate_object then null; end $$;

grant select, insert, update, delete on public.vibe_posts to service_role;


-- ────────────────────────────────────────────────────────────────────────────
-- SECTION E — Verify (read-only). Expect: rls_enabled = true for all four,
-- and no anon/authenticated rows for the three new tables.
-- ────────────────────────────────────────────────────────────────────────────
select c.relname as table_name, c.relrowsecurity as rls_enabled
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('advertise_inquiries', 'event_submissions', 'community_tips', 'vibe_posts')
order by 1;

select table_name, grantee, string_agg(privilege_type, ', ' order by privilege_type) as privileges
from information_schema.role_table_grants
where table_schema = 'public'
  and table_name in ('advertise_inquiries', 'event_submissions', 'community_tips')
  and grantee in ('anon', 'authenticated', 'service_role')
group by 1, 2
order by 1, 2;
