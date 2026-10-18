-- Plant identification. A hiker photographs a plant on the trail, Pl@ntNet names it
-- (through the identify-plant Edge Function), and the hiker keeps it in My Finds.
-- Photos go to the private plant-photos bucket at <user_id>/<file>.jpg.

-- ── Flora field notes ───────────────────────────────────────────────────────
-- Pl@ntNet gives scientific and common names. This adds what it can't: Filipino
-- names, whether a plant is found only in the Philippines, and a short description.
-- Matched on the scientific name without its author ("Medinilla magnifica").

create table public.flora (
  scientific_name text primary key check (char_length(scientific_name) between 3 and 120),
  local_name text check (char_length(local_name) <= 60),
  common_name text check (char_length(common_name) <= 80),
  family text not null check (char_length(family) <= 60),
  is_ph_endemic boolean not null default false,
  plant_type text check (char_length(plant_type) <= 40),
  blooms text check (char_length(blooms) <= 40),
  habitat text check (char_length(habitat) <= 40),
  about text check (char_length(about) <= 600),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger flora_set_updated_at before update on public.flora
  for each row execute function public.set_updated_at();

-- ── Finds ───────────────────────────────────────────────────────────────────

create table public.plant_finds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  photo_path text not null unique check (char_length(photo_path) <= 200),
  -- The part of the plant the hiker said they photographed. 'auto' lets Pl@ntNet decide.
  organ text not null default 'auto' check (organ in ('flower', 'leaf', 'auto')),
  scientific_name text not null check (char_length(scientific_name) between 3 and 120),
  common_name text check (char_length(common_name) <= 120),
  family text check (char_length(family) <= 120),
  score numeric(4, 3) not null check (score between 0 and 1),
  -- The runners-up, for "Not quite right? Other matches":
  -- [{ "scientific_name": "...", "common_name": "...", "family": "...", "score": 0.03 }, ...]
  other_matches jsonb not null default '[]'::jsonb check (
    case when jsonb_typeof(other_matches) = 'array' then jsonb_array_length(other_matches) <= 5 else false end
  ),
  -- The trail of the hike the hiker was on, when the app could tell.
  trail_id uuid references public.trails (id) on delete set null,
  spotted_on date not null default public.manila_today(),
  created_at timestamptz not null default now()
);

create index plant_finds_user_spotted_idx on public.plant_finds (user_id, spotted_on desc, created_at desc);
create index plant_finds_trail_idx on public.plant_finds (trail_id);

-- ── Daily identification cap ────────────────────────────────────────────────
-- The free Pl@ntNet plan allows 500 identifications a day for the whole app, so each
-- hiker gets a share. The identify-plant Edge Function claims one before calling it.

create table public.plant_id_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);

-- Counts one identification for the signed-in hiker today (Manila time). False once
-- they're past the day's limit (PLANT_IDS_PER_DAY in packages/schemas).
create function public.claim_plant_identification()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_count integer;
begin
  if v_user is null then
    raise exception 'Sign in to identify plants' using errcode = '42501', hint = 'not_signed_in';
  end if;

  insert into public.plant_id_usage as u (user_id, day, count)
  values (v_user, public.manila_today(), 1)
  on conflict (user_id, day) do update set count = u.count + 1
  returning u.count into v_count;

  return v_count <= 30;
end;
$$;

revoke execute on function public.claim_plant_identification() from public, anon, authenticated;
grant execute on function public.claim_plant_identification() to authenticated;

-- ── Access ──────────────────────────────────────────────────────────────────

alter table public.flora enable row level security;
alter table public.plant_finds enable row level security;
alter table public.plant_id_usage enable row level security;

revoke all on public.flora, public.plant_finds, public.plant_id_usage from anon, authenticated;

-- Field notes are public reference data, edited through migrations.
grant select on public.flora to anon, authenticated;
create policy "Flora notes are public" on public.flora
  for select to anon, authenticated using (true);

-- Hikers keep, read, and delete their own finds. Nothing is edited after saving.
grant select, delete on public.plant_finds to authenticated;
grant insert (photo_path, organ, scientific_name, common_name, family, score, other_matches, trail_id, spotted_on)
  on public.plant_finds to authenticated;

create policy "Hikers read their finds" on public.plant_finds
  for select to authenticated using (user_id = (select auth.uid()));
-- A photo saved offline is identified later, so the day it was spotted may be in the past,
-- but not the future.
create policy "Hikers save finds" on public.plant_finds
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and photo_path like (select auth.uid())::text || '/%'
    and spotted_on <= public.manila_today()
    and (trail_id is null or exists (select 1 from public.trails t where t.id = trail_id and t.is_published))
  );
create policy "Hikers delete their finds" on public.plant_finds
  for delete to authenticated using (user_id = (select auth.uid()));

-- plant_id_usage has no policies and no grants: only claim_plant_identification() touches it.

-- ── Photos ──────────────────────────────────────────────────────────────────
-- The app shrinks photos to 1280 px and re-encodes them, which drops EXIF (GPS included).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('plant-photos', 'plant-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

create policy "Hikers upload their plant photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'plant-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Hikers read their plant photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'plant-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "Hikers delete their plant photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'plant-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ── Field notes ─────────────────────────────────────────────────────────────
-- Plants hikers meet on Luzon trails. Only facts we're sure of are filled in; the app
-- hides empty fields. Review with a botanist before adding bloom seasons.

insert into public.flora (scientific_name, local_name, common_name, family, is_ph_endemic, plant_type, habitat, about) values
  ('Medinilla magnifica', 'Kapa-kapa', 'Rose grape', 'Melastomataceae', true, 'Epiphytic shrub', 'Humid forest',
   'Grows on trees in the humid forests of the Philippines, taking its water from rain and mist. Its pink bracts and flower clusters hang in long, drooping bunches that look like grapes.'),
  ('Nepenthes alata', null, 'Winged pitcher plant', 'Nepenthaceae', true, 'Carnivorous vine', 'Forest edges',
   'A pitcher plant that catches insects in its hanging pitchers. It grows only in the Philippines.'),
  ('Strongylodon macrobotrys', 'Tayabak', 'Jade vine', 'Fabaceae', true, 'Woody vine', 'Lowland forest',
   'A climbing vine with long, hanging clusters of blue-green, claw-shaped flowers. It grows wild only in the Philippines.'),
  ('Pinus kesiya', null, 'Benguet pine', 'Pinaceae', false, 'Tree', 'Pine forest',
   'The pine of the Cordillera highlands, with long needles in bundles of three. It forms the pine forests of Benguet and the lower slopes of Mt. Pulag.'),
  ('Yushania niitakayamensis', null, 'Dwarf bamboo', 'Poaceae', false, 'Bamboo', 'Mountain grassland',
   'A short, clumping bamboo that blankets the grassland summit of Mt. Pulag. It also grows in the mountains of Taiwan.'),
  ('Rubus rosifolius', 'Sampinit', 'Roseleaf bramble', 'Rosaceae', false, 'Shrub', 'Forest edges',
   'A thorny shrub with white flowers and bright red fruit that looks like a raspberry.'),
  ('Spathoglottis plicata', null, 'Philippine ground orchid', 'Orchidaceae', false, 'Ground orchid', 'Grassy slopes',
   'An orchid that grows in the ground rather than on trees, with purple flowers on tall stalks. Common on open, grassy trail sides.'),
  ('Sphaeropteris lepifera', null, 'Tree fern', 'Cyatheaceae', false, 'Tree fern', 'Mountain forest',
   'A fern that grows a slender trunk topped with a crown of large, arching fronds.'),
  ('Dicranopteris linearis', 'Kilob', 'Forked fern', 'Gleicheniaceae', false, 'Fern', 'Open slopes',
   'A fern whose fronds fork again and again, forming thick mats on open slopes and trail cuts.'),
  ('Melastoma malabathricum', null, 'Malabar melastome', 'Melastomataceae', false, 'Shrub', 'Open areas',
   'A shrub with pink-purple, five-petaled flowers, common in sunny clearings and along trails.'),
  ('Imperata cylindrica', 'Kogon', 'Cogon grass', 'Poaceae', false, 'Grass', 'Open grassland',
   'A tall grass with silvery-white plumes that covers the open slopes of many Luzon day hikes.'),
  ('Lantana camara', 'Kantutay', 'Lantana', 'Verbenaceae', false, 'Shrub', 'Trail sides',
   'A shrub with small clusters of orange, pink, and yellow flowers. It came from the Americas and has spread widely. Its unripe berries are poisonous.');
