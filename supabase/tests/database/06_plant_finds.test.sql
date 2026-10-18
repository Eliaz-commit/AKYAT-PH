-- Plant identification: the flora notes, My Finds rows, plant photos in storage, and
-- the daily identification cap.

begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ── Fixtures ────────────────────────────────────────────────────────────────

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('c0000000-0000-4000-a000-000000000001', 'hiker1@flora.local', 'authenticated', 'authenticated', '{"full_name":"Flora One"}'),
  ('c0000000-0000-4000-a000-000000000002', 'hiker2@flora.local', 'authenticated', 'authenticated', '{"full_name":"Flora Two"}');

insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published) values
  ('c2000000-0000-4000-a000-000000000001', 'flora-trail', 'Flora Trail', 'Mt. Flora', 'CAR', 'Benguet', 2000, 3, true),
  ('c2000000-0000-4000-a000-000000000002', 'flora-draft', 'Flora Draft', 'Mt. Draft', 'CAR', 'Benguet', 2000, 3, false);

-- ── Function privileges ─────────────────────────────────────────────────────

select ok(not has_function_privilege('anon', 'public.claim_plant_identification()', 'execute'),
  'anon: cannot claim an identification');
select ok(has_function_privilege('authenticated', 'public.claim_plant_identification()', 'execute'),
  'authenticated: can claim an identification');

-- ── Anonymous visitor ───────────────────────────────────────────────────────

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is(
  (select local_name from public.flora where scientific_name = 'Medinilla magnifica'),
  'Kapa-kapa',
  'anon: reads flora notes'
);
select throws_ok($$select 1 from public.plant_finds$$, '42501', null, 'anon: cannot read finds');
select throws_ok($$select 1 from public.plant_id_usage$$, '42501', null, 'anon: cannot read usage');

-- ── Hiker 1 ─────────────────────────────────────────────────────────────────

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select throws_ok(
  $$insert into public.flora (scientific_name, family) values ('Fakeus plantus', 'Fakeaceae')$$,
  '42501', null, 'hiker: cannot add flora notes'
);
select throws_ok($$select 1 from public.plant_id_usage$$, '42501', null, 'hiker: cannot read usage');

select ok(public.claim_plant_identification(), 'hiker: first identification of the day is allowed');
select is(
  (select count(*)::int from generate_series(2, 30) where public.claim_plant_identification()),
  29,
  'hiker: identifications 2 to 30 are allowed'
);
select ok(not public.claim_plant_identification(), 'hiker: the 31st identification of the day is refused');

select lives_ok(
  $$insert into public.plant_finds (photo_path, organ, scientific_name, common_name, family, score, other_matches, trail_id)
    values ('c0000000-0000-4000-a000-000000000001/kapa.jpg', 'flower', 'Medinilla magnifica', 'Rose grape',
            'Melastomataceae', 0.962, '[{"scientific_name":"Medinilla speciosa","score":0.03}]',
            'c2000000-0000-4000-a000-000000000001')$$,
  'hiker: saves a find into their own folder'
);
select is(
  (select user_id::text || ' ' || spotted_on::text from public.plant_finds where photo_path like 'c0000000-0000-4000-a000-000000000001/%'),
  'c0000000-0000-4000-a000-000000000001 ' || public.manila_today()::text,
  'hiker: the find belongs to them and was spotted today'
);
select lives_ok(
  $$insert into public.plant_finds (photo_path, scientific_name, score, spotted_on)
    values ('c0000000-0000-4000-a000-000000000001/offline.jpg', 'Pinus kesiya', 0.8, public.manila_today() - 3)$$,
  'hiker: saves a find spotted earlier (identified after the hike)'
);
select throws_ok(
  $$insert into public.plant_finds (photo_path, scientific_name, score, spotted_on)
    values ('c0000000-0000-4000-a000-000000000001/future.jpg', 'Pinus kesiya', 0.8, public.manila_today() + 1)$$,
  '42501', null, 'hiker: cannot save a find spotted in the future'
);
select throws_ok(
  $$insert into public.plant_finds (photo_path, scientific_name, score)
    values ('c0000000-0000-4000-a000-000000000002/theirs.jpg', 'Pinus kesiya', 0.8)$$,
  '42501', null, 'hiker: cannot save a find pointing at someone else''s photo folder'
);
select throws_ok(
  $$insert into public.plant_finds (photo_path, scientific_name, score, trail_id)
    values ('c0000000-0000-4000-a000-000000000001/draft.jpg', 'Pinus kesiya', 0.8, 'c2000000-0000-4000-a000-000000000002')$$,
  '42501', null, 'hiker: cannot tag a find with an unpublished trail'
);
select throws_ok(
  $$insert into public.plant_finds (user_id, photo_path, scientific_name, score)
    values ('c0000000-0000-4000-a000-000000000002', 'c0000000-0000-4000-a000-000000000002/x.jpg', 'Pinus kesiya', 0.8)$$,
  '42501', null, 'hiker: cannot choose who a find belongs to'
);
select throws_ok(
  $$update public.plant_finds set scientific_name = 'Lantana camara'$$,
  '42501', null, 'hiker: cannot edit a saved find'
);

select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('plant-photos', 'c0000000-0000-4000-a000-000000000001/kapa.jpg')$$,
  'hiker: uploads a photo into their own folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('plant-photos', 'c0000000-0000-4000-a000-000000000002/sneaky.jpg')$$,
  '42501', null, 'hiker: cannot upload into someone else''s folder'
);

-- ── Hiker 2 ─────────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000002","role":"authenticated"}';

select is((select count(*)::int from public.plant_finds), 0, 'another hiker: sees none of hiker 1''s finds');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'plant-photos' and name like 'c0000000-0000-4000-a000-000000000001/%'),
  0,
  'another hiker: cannot see hiker 1''s photos'
);
delete from public.plant_finds;

-- ── Hiker 1 again ───────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.plant_finds), 2, 'hiker: another hiker''s delete left their finds alone');
delete from public.plant_finds where photo_path = 'c0000000-0000-4000-a000-000000000001/offline.jpg';
select is((select count(*)::int from public.plant_finds), 1, 'hiker: deletes their own find');

select * from finish();
rollback;
