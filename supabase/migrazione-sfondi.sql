-- ============================================================================
-- KING: sfondi del tavolo personali (foto dalla galleria) salvati nell'account.
-- Da eseguire UNA volta: Supabase → SQL Editor → New query → Run.
-- Ogni utente vede, aggiunge e rimuove SOLO le proprie foto (max 12, max ~650 KB l'una).
-- ============================================================================
create table if not exists public.user_felts (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  image       text not null check (image like 'data:image/jpeg;base64,%' and octet_length(image) <= 650000),
  created_at  timestamptz not null default now()
);
create index if not exists user_felts_user_idx on public.user_felts(user_id);

-- al massimo 12 foto per utente
create or replace function public.user_felts_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.user_felts where user_id = new.user_id) >= 12 then
    raise exception 'Hai già 12 sfondi: rimuovine uno.';
  end if;
  return new;
end $$;
drop trigger if exists user_felts_limit on public.user_felts;
create trigger user_felts_limit before insert on public.user_felts for each row execute function public.user_felts_limit();

alter table public.user_felts enable row level security;
drop policy if exists "sfondi: leggo i miei" on public.user_felts;
create policy "sfondi: leggo i miei" on public.user_felts for select using (auth.uid() = user_id);
drop policy if exists "sfondi: aggiungo i miei" on public.user_felts;
create policy "sfondi: aggiungo i miei" on public.user_felts for insert with check (auth.uid() = user_id);
drop policy if exists "sfondi: rimuovo i miei" on public.user_felts;
create policy "sfondi: rimuovo i miei" on public.user_felts for delete using (auth.uid() = user_id);
grant select, insert, delete on public.user_felts to authenticated;
grant select, insert, update, delete on public.user_felts to service_role;
revoke all on public.user_felts from anon;

-- tappeto scelto, ritrovato su ogni dispositivo
alter table public.profiles add column if not exists felt text check (felt is null or char_length(felt) <= 60);
grant update (felt) on public.profiles to authenticated;
