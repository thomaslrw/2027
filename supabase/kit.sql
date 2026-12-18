-- Toolkit click counts. Run once in Supabase: SQL editor -> New query -> paste -> Run.
-- Anyone visiting the toolkit can ADD an anonymous event. Nobody can read rows directly;
-- the dashboard reads only totals through kit_stats().
create table if not exists public.kit_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('view', 'open', 'copy', 'link', 'follow')),
  item text not null default '' check (char_length(item) <= 80),
  src text not null default 'direct' check (src in ('instagram', 'tiktok', 'youtube', 'direct', 'other'))
);
alter table public.kit_events enable row level security;
drop policy if exists "anyone can add a kit event" on public.kit_events;
create policy "anyone can add a kit event" on public.kit_events for insert to anon, authenticated with check (true);
grant insert on public.kit_events to anon, authenticated;
revoke select, update, delete on public.kit_events from anon, authenticated;

create or replace function public.kit_stats(days int default 90)
returns table (day date, kind text, item text, src text, n bigint)
language sql security definer set search_path = public as $$
  select (created_at at time zone 'Europe/London')::date, kind, item, src, count(*)
  from kit_events where created_at > now() - make_interval(days => days)
  group by 1, 2, 3, 4 order by 1;
$$;
grant execute on function public.kit_stats(int) to anon, authenticated;
