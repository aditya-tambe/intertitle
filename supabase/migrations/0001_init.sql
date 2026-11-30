-- Intertitle · 0001_init
-- Sync tables for the local-first app (PLAN.md §3.3).
--
-- The app keeps everything in IndexedDB and syncs whole rows here:
--   * each row is the app's JSON in `data`, plus the columns sync needs;
--   * `updated_at` / `deleted_at` are the CLIENT's clocks (ms since epoch);
--   * `server_updated_at` is stamped by the trigger on every write and is
--     what devices pull from ("everything changed since my cursor");
--   * rows are never hard-deleted: a delete is a tombstone (`deleted_at`).
--
-- Run it once in the Supabase dashboard: SQL Editor → New query → paste → Run.
-- It is safe to run again.

-- ─── Tables ──────────────────────────────────────────────────────────────

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  username    text unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at  timestamptz not null default now()
);

-- Keyed per user: one device can hold rows that were synced to account A and
-- later push them to account B (sign out, keep the data, sign in elsewhere);
-- with a global id key those upserts would hit A's rows and fail RLS.
create table if not exists public.entries (
  id                 uuid not null,
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  data               jsonb not null,
  updated_at         bigint not null,
  deleted_at         bigint,
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists public.watchlist (
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  media_key          text not null,
  data               jsonb not null,
  updated_at         bigint not null,
  deleted_at         bigint,
  server_updated_at  timestamptz not null default now(),
  primary key (user_id, media_key)
);

-- Pulls read "my rows, changed since T".
create index if not exists entries_user_sync_idx   on public.entries   (user_id, server_updated_at);
create index if not exists watchlist_user_sync_idx on public.watchlist (user_id, server_updated_at);

-- ─── Trigger: stamp server_updated_at, keep the newest write ────────────

create or replace function public.intertitle_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- Last write wins on the client clock: an older write (say, from a
    -- phone that was offline for a week) never replaces a newer one.
    if new.updated_at < old.updated_at then
      return null;  -- skip this row's update; the newer version stays
    end if;
    new.user_id := old.user_id;  -- rows never change owner
  end if;
  new.server_updated_at := now();
  return new;
end;
$$;

drop trigger if exists entries_touch on public.entries;
create trigger entries_touch
  before insert or update on public.entries
  for each row execute function public.intertitle_touch();

drop trigger if exists watchlist_touch on public.watchlist;
create trigger watchlist_touch
  before insert or update on public.watchlist
  for each row execute function public.intertitle_touch();

-- ─── Row-level security: you only ever see and write your own rows ──────
-- There is no delete policy on purpose: the app soft-deletes.

alter table public.profiles  enable row level security;
alter table public.entries   enable row level security;
alter table public.watchlist enable row level security;

drop policy if exists "profiles: select own" on public.profiles;
drop policy if exists "profiles: insert own" on public.profiles;
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: select own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: insert own" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "entries: select own" on public.entries;
drop policy if exists "entries: insert own" on public.entries;
drop policy if exists "entries: update own" on public.entries;
create policy "entries: select own" on public.entries
  for select to authenticated using (user_id = (select auth.uid()));
create policy "entries: insert own" on public.entries
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "entries: update own" on public.entries
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "watchlist: select own" on public.watchlist;
drop policy if exists "watchlist: insert own" on public.watchlist;
drop policy if exists "watchlist: update own" on public.watchlist;
create policy "watchlist: select own" on public.watchlist
  for select to authenticated using (user_id = (select auth.uid()));
create policy "watchlist: insert own" on public.watchlist
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "watchlist: update own" on public.watchlist
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- ─── API access ──────────────────────────────────────────────────────────
-- Signed-in users reach these tables through the Data API (RLS above still
-- applies). Signed-out visitors (the anon role) get nothing.

grant usage on schema public to authenticated;
grant select, insert, update on public.profiles, public.entries, public.watchlist to authenticated;
revoke all on public.profiles, public.entries, public.watchlist from anon;
