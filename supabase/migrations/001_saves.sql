-- Etheria: cloud saves. Run once in the Supabase SQL Editor (safe to run again).
create table if not exists public.saves (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null check (octet_length(data::text) < 100000),
  revision integer not null default 1 check (revision > 0),
  updated_at timestamptz not null default now()
);

alter table public.saves enable row level security;

revoke all on public.saves from anon, authenticated;
grant select, insert, update on public.saves to authenticated;

drop policy if exists "read own save" on public.saves;
create policy "read own save" on public.saves
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "create own save" on public.saves;
create policy "create own save" on public.saves
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "update own save" on public.saves;
create policy "update own save" on public.saves
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists saves_touch on public.saves;
create trigger saves_touch before update on public.saves
  for each row execute function public.touch_updated_at();
