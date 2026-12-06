begin;

create table public.market_research_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  document jsonb not null check (jsonb_typeof(document) = 'object' and octet_length(document::text) <= 48000)
);

create index market_research_reports_owner_created_at
  on public.market_research_reports (user_id, created_at desc);

alter table public.market_research_reports enable row level security;
revoke all on public.market_research_reports from public, anon, authenticated;
grant select, delete on public.market_research_reports to authenticated;
grant insert (document) on public.market_research_reports to authenticated;

create policy "Read own research" on public.market_research_reports
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "Save own research" on public.market_research_reports
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Delete own research" on public.market_research_reports
  for delete to authenticated using ((select auth.uid()) = user_id);

commit;
