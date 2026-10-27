-- Saved trails: a hiker's wishlist. The app shows them on Profile under "Saved" and as
-- a filled heart on trail pages. Hikers add and remove their own; nobody else sees them.
-- Deleting an account removes them (auth.users → profiles → saved_trails cascade).

create table public.saved_trails (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  trail_id uuid not null references public.trails (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, trail_id)
);

create index saved_trails_user_created_idx on public.saved_trails (user_id, created_at desc);
create index saved_trails_trail_idx on public.saved_trails (trail_id);

-- ── Access ──────────────────────────────────────────────────────────────────

alter table public.saved_trails enable row level security;
revoke all on public.saved_trails from anon, authenticated;

-- Saving is a plain insert of the trail; user_id and created_at come from their defaults.
-- Nothing is edited after saving.
grant select, delete on public.saved_trails to authenticated;
grant insert (trail_id) on public.saved_trails to authenticated;

create policy "Hikers read their saved trails" on public.saved_trails
  for select to authenticated using (user_id = (select auth.uid()));

create policy "Hikers save published trails" on public.saved_trails
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.trails t where t.id = trail_id and t.is_published)
  );

create policy "Hikers unsave their trails" on public.saved_trails
  for delete to authenticated using (user_id = (select auth.uid()));
