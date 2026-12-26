-- Run once in the Supabase SQL editor. Each account can only see its own row.
create table if not exists public.progress (
  user_id uuid primary key default auth.uid() references auth.users on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.progress enable row level security;
create policy "own row" on public.progress for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.progress to authenticated;
