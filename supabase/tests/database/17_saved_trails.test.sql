-- Saved trails: hikers keep a private wishlist of published trails.

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- ── Fixtures ────────────────────────────────────────────────────────────────

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('d0000000-0000-4000-a000-000000000001', 'hiker1@saved.local', 'authenticated', 'authenticated', '{"full_name":"Saved One"}'),
  ('d0000000-0000-4000-a000-000000000002', 'hiker2@saved.local', 'authenticated', 'authenticated', '{"full_name":"Saved Two"}');

insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published) values
  ('d2000000-0000-4000-a000-000000000001', 'saved-trail', 'Saved Trail', 'Mt. Saved', 'CAR', 'Benguet', 2000, 3, true),
  ('d2000000-0000-4000-a000-000000000002', 'saved-other', 'Saved Other', 'Mt. Other', 'CAR', 'Benguet', 1500, 2, true),
  ('d2000000-0000-4000-a000-000000000003', 'saved-draft', 'Saved Draft', 'Mt. Draft', 'CAR', 'Benguet', 2000, 3, false);

-- ── Anonymous visitor ───────────────────────────────────────────────────────

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select throws_ok($$select 1 from public.saved_trails$$, '42501', null, 'anon: cannot read saved trails');
select throws_ok(
  $$insert into public.saved_trails (trail_id) values ('d2000000-0000-4000-a000-000000000001')$$,
  '42501', null, 'anon: cannot save a trail'
);

-- ── Hiker 1 ─────────────────────────────────────────────────────────────────

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select lives_ok(
  $$insert into public.saved_trails (trail_id) values ('d2000000-0000-4000-a000-000000000001')$$,
  'hiker: saves a published trail'
);
select lives_ok(
  $$insert into public.saved_trails (trail_id) values ('d2000000-0000-4000-a000-000000000002')$$,
  'hiker: saves a second trail'
);
select is(
  (select user_id::text from public.saved_trails where trail_id = 'd2000000-0000-4000-a000-000000000001'),
  'd0000000-0000-4000-a000-000000000001',
  'hiker: the saved trail is theirs'
);
select throws_ok(
  $$insert into public.saved_trails (trail_id) values ('d2000000-0000-4000-a000-000000000001')$$,
  '23505', null, 'hiker: saving the same trail twice is refused'
);
select throws_ok(
  $$insert into public.saved_trails (trail_id) values ('d2000000-0000-4000-a000-000000000003')$$,
  '42501', null, 'hiker: cannot save an unpublished trail'
);
select throws_ok(
  $$insert into public.saved_trails (user_id, trail_id)
    values ('d0000000-0000-4000-a000-000000000002', 'd2000000-0000-4000-a000-000000000001')$$,
  '42501', null, 'hiker: cannot save a trail for someone else'
);
select throws_ok(
  $$update public.saved_trails set created_at = now() - interval '1 year'$$,
  '42501', null, 'hiker: cannot edit a saved trail'
);

-- ── Another hiker ───────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000002","role":"authenticated"}';

select is((select count(*)::int from public.saved_trails), 0, 'another hiker: sees none of hiker 1''s saved trails');
delete from public.saved_trails;

-- ── Hiker 1 again ───────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select is((select count(*)::int from public.saved_trails), 2, 'hiker: another hiker''s delete left their saved trails alone');
delete from public.saved_trails where trail_id = 'd2000000-0000-4000-a000-000000000002';
select is((select count(*)::int from public.saved_trails), 1, 'hiker: unsaves a trail');

-- ── Account deletion ────────────────────────────────────────────────────────

select lives_ok($$select public.delete_my_account()$$, 'hiker: deletes their account');

reset role;
select is(
  (select count(*)::int from public.saved_trails where user_id = 'd0000000-0000-4000-a000-000000000001'),
  0,
  'deleting the account removes its saved trails'
);

select * from finish();
rollback;
