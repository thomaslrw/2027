-- Branding dashboard: your own ideas, saved reels and post progress.
-- Paste this whole file into Supabase > SQL Editor and press Run, once.

create table if not exists public.brand_items (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.brand_items enable row level security;

-- Each signed-in person can only see and change their own items.
drop policy if exists "read own brand items" on public.brand_items;
create policy "read own brand items" on public.brand_items
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists "insert own brand items" on public.brand_items;
create policy "insert own brand items" on public.brand_items
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists "update own brand items" on public.brand_items;
create policy "update own brand items" on public.brand_items
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "delete own brand items" on public.brand_items;
create policy "delete own brand items" on public.brand_items
  for delete to authenticated using (auth.uid() = user_id);
