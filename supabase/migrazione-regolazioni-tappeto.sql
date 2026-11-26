-- KING: regolazioni del tappeto (ingrandimento, posizione, scurezza) salvate nel profilo.
-- Da eseguire UNA volta: Supabase -> SQL Editor -> New query -> Run.
alter table public.profiles add column if not exists felt_prefs jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_felt_prefs_check;
alter table public.profiles add constraint profiles_felt_prefs_check
  check (jsonb_typeof(felt_prefs) = 'object' and pg_column_size(felt_prefs) < 20000);
grant update (felt_prefs) on public.profiles to authenticated;
