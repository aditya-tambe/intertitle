-- Intertitle · 0002_entries_per_user_key
-- Re-key public.entries on (user_id, id) instead of id alone.
--
-- Why: the app upserts with onConflict "user_id,id". With a global id key, a
-- device that synced account A, then signed out keeping its data and signed
-- in as account B, would push A's entry ids again; ON CONFLICT (id) DO UPDATE
-- then hits rows owned by A, row-level security raises an error, the whole
-- batch fails and sync stays paused for B.
--
-- Run it once after 0001 (SQL Editor → New query → paste → Run). It is safe to
-- run again, and does nothing on a database created from the current 0001.

do $$
declare
  pk_cols text[];
begin
  select array_agg(a.attname::text order by a.attname)
    into pk_cols
    from pg_index i
    join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
   where i.indrelid = 'public.entries'::regclass and i.indisprimary;

  if pk_cols = array['id'] then
    alter table public.entries drop constraint entries_pkey;
    alter table public.entries add constraint entries_pkey primary key (user_id, id);
  end if;
end;
$$;
