-- supabase/vibe_check_adjustments_internal.sql
--
-- OPTIONAL follow-up to the "Vibe Check shows actual votes" change. NOT APPLIED.
-- Apply by hand in the godocity Supabase SQL Editor only after PM approval, and
-- only after the site change is live (the old SidebarPoll reads this table with
-- the anon key; once it no longer does, nothing public needs it).
--
-- What it does: the manual adjustment history stops being publicly readable
-- through the anon key. It keeps every row: nothing is deleted or changed.
-- The Vibe Admin audit view (functions/api/vibe-admin.js) reads it with the
-- service role, which bypasses RLS, so the audit view keeps working.

drop policy if exists "Public can read vote adjustments" on public.vibe_check_adjustments;

-- RLS stays enabled with no anon/authenticated policies: only the service role reads or writes.
alter table public.vibe_check_adjustments enable row level security;

-- Rollback (restores the previous public read policy):
-- create policy "Public can read vote adjustments"
--   on public.vibe_check_adjustments for select to anon, authenticated using (true);
