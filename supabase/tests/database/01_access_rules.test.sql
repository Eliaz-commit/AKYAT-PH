-- Phase 2 gate: access rules hold for every role.
-- Run with `pnpm db:test` (supabase test db). Everything rolls back.

begin;
create extension if not exists pgtap with schema extensions;
select plan(34);

-- ── Fixtures (as postgres, RLS bypassed) ────────────────────────────────────
-- f0…01 admin · f0…02 owner of A (verified) · f0…03 staff of A
-- f0…04 owner of B (pending) · f0…05 hiker 1 · f0…06 hiker 2

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('f0000000-0000-4000-a000-000000000001', 'admin@test.local',   'authenticated', 'authenticated', '{"full_name":"Test Admin"}'),
  ('f0000000-0000-4000-a000-000000000002', 'owner-a@test.local', 'authenticated', 'authenticated', '{"full_name":"Owner A"}'),
  ('f0000000-0000-4000-a000-000000000003', 'staff-a@test.local', 'authenticated', 'authenticated', '{"full_name":"Staff A"}'),
  ('f0000000-0000-4000-a000-000000000004', 'owner-b@test.local', 'authenticated', 'authenticated', '{"full_name":"Owner B"}'),
  ('f0000000-0000-4000-a000-000000000005', 'hiker1@test.local',  'authenticated', 'authenticated', '{"full_name":"Hiker One"}'),
  ('f0000000-0000-4000-a000-000000000006', 'hiker2@test.local',  'authenticated', 'authenticated', '{"full_name":"Hiker Two"}');
update public.profiles set is_admin = true where id = 'f0000000-0000-4000-a000-000000000001';

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('f1000000-0000-4000-a000-000000000001', 'Test Operator A', 'test-operator-a', 'verified', 'f0000000-0000-4000-a000-000000000002'),
  ('f1000000-0000-4000-a000-000000000002', 'Test Operator B', 'test-operator-b', 'pending',  'f0000000-0000-4000-a000-000000000004');
insert into public.operator_members (operator_id, user_id, role)
values ('f1000000-0000-4000-a000-000000000001', 'f0000000-0000-4000-a000-000000000003', 'staff');

insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published) values
  ('f2000000-0000-4000-a000-000000000001', 'test-trail',   'Test Trail',   'Mt. Test',   'CAR', 'Benguet', 2000, 3, true),
  ('f2000000-0000-4000-a000-000000000002', 'hidden-trail', 'Hidden Trail', 'Mt. Hidden', 'CAR', 'Benguet', 1500, 2, false);

-- A1 published (capacity 3) · A2 draft · B1 "published" by an unverified operator (inserted
-- directly to prove it stays hidden) · B2 draft
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('f3000000-0000-4000-a000-000000000001', 'f2000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000001',
   'A1 published', public.manila_today() + 10, public.manila_today() + 11, 3, 1000, 'published'),
  ('f3000000-0000-4000-a000-000000000002', 'f2000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000001',
   'A2 draft', public.manila_today() + 20, public.manila_today() + 21, 10, 1000, 'draft'),
  ('f3000000-0000-4000-a000-000000000003', 'f2000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000002',
   'B1 unverified', public.manila_today() + 10, public.manila_today() + 11, 10, 1000, 'published'),
  ('f3000000-0000-4000-a000-000000000004', 'f2000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000002',
   'B2 draft', public.manila_today() + 12, public.manila_today() + 13, 10, 1000, 'draft');

-- ── Anonymous visitor ───────────────────────────────────────────────────────

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is(
  (select array_agg(slug order by slug) from public.trails where slug in ('test-trail', 'hidden-trail')),
  array['test-trail'],
  'anon: sees published trails only'
);
select is(
  (select count(*)::int from public.expeditions where id::text like 'f3%'),
  1,
  'anon: sees only published trips of verified operators'
);
select throws_ok($$select 1 from public.bookings$$, '42501', null, 'anon: cannot read bookings');
select throws_ok($$select 1 from public.participants$$, '42501', null, 'anon: cannot read participants');
select throws_ok(
  $$select public.hold_seats('f3000000-0000-4000-a000-000000000001', '[]', true)$$,
  '42501', null, 'anon: cannot hold seats'
);

-- ── Hiker 1 ─────────────────────────────────────────────────────────────────

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000005","role":"authenticated"}';

select lives_ok(
  $$select public.hold_seats(
      'f3000000-0000-4000-a000-000000000001',
      '[{"full_name":"Hiker One","birthdate":"1998-01-01","emergency_contact_name":"Mom One","emergency_contact_phone":"09170000001","is_booker":true},
        {"full_name":"Friend One","birthdate":"1999-02-02","emergency_contact_name":"Mom Friend","emergency_contact_phone":"09170000002"}]',
      true)$$,
  'hiker 1: holds 2 seats'
);
select is((select count(*)::int from public.bookings), 1, 'hiker 1: sees exactly their own booking');
select is((select count(*)::int from public.participants), 2, 'hiker 1: sees their 2 participants');
select is((select count(*)::int from public.clearances), 6, 'hiker 1: sees 3 clearance items per participant');
select is(
  (select seats_taken from public.expeditions where id = 'f3000000-0000-4000-a000-000000000001'),
  2, 'hiker 1: seats_taken went up by 2'
);
select is(
  (select count(*)::int from public.permits where expedition_id = 'f3000000-0000-4000-a000-000000000001'),
  1, 'hiker 1: sees the permit for a trip they booked'
);
select is(
  (select count(*)::int from public.expeditions where id = 'f3000000-0000-4000-a000-000000000002'),
  0, 'hiker 1: cannot see another operator''s draft'
);
select throws_ok(
  $$insert into public.bookings (expedition_id, booker_id, seats, total_php, consent_at)
    values ('f3000000-0000-4000-a000-000000000001', auth.uid(), 1, 0, now())$$,
  '42501', null, 'hiker 1: cannot insert a booking directly'
);
select throws_ok(
  $$update public.expeditions set seats_taken = 0 where id = 'f3000000-0000-4000-a000-000000000001'$$,
  '42501', null, 'hiker 1: cannot change seats_taken'
);
select throws_ok(
  $$update public.profiles set is_admin = true where id = auth.uid()$$,
  '42501', null, 'hiker 1: cannot make themselves admin'
);
select lives_ok(
  $$update public.profiles set full_name = 'Hiker Uno' where id = auth.uid()$$,
  'hiker 1: can edit their own name'
);

-- ── Hiker 2 ─────────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000006","role":"authenticated"}';

select is(
  (select count(*)::int from public.bookings where expedition_id = 'f3000000-0000-4000-a000-000000000001'),
  0, 'hiker 2: cannot see hiker 1''s booking'
);
select is(
  (select count(*)::int from public.profiles where id = 'f0000000-0000-4000-a000-000000000005'),
  0, 'hiker 2: cannot see hiker 1''s profile'
);
select throws_ok(
  $$select public.hold_seats(
      'f3000000-0000-4000-a000-000000000001',
      '[{"full_name":"Hiker Two","birthdate":"1990-01-01","emergency_contact_name":"Dad Two","emergency_contact_phone":"09170000003"},
        {"full_name":"Friend Two","birthdate":"1991-01-01","emergency_contact_name":"Dad Friend","emergency_contact_phone":"09170000004"}]',
      true)$$,
  '23514', null, 'hiker 2: cannot take 2 seats when only 1 is left'
);
select lives_ok(
  $$select public.hold_seats(
      'f3000000-0000-4000-a000-000000000001',
      '[{"full_name":"Hiker Two","birthdate":"1990-01-01","emergency_contact_name":"Dad Two","emergency_contact_phone":"09170000003"}]',
      true)$$,
  'hiker 2: takes the last seat'
);
select throws_ok(
  $$select public.hold_seats('f3000000-0000-4000-a000-000000000003',
      '[{"full_name":"Hiker Two","birthdate":"1990-01-01","emergency_contact_name":"Dad Two","emergency_contact_phone":"09170000003"}]',
      true)$$,
  'P0002', null, 'hiker 2: cannot book a trip from an unverified operator'
);

-- Hiker 1 can't pay hiker 2's booking.
reset role;
select set_config('test.hiker2_booking',
  (select id::text from public.bookings where booker_id = 'f0000000-0000-4000-a000-000000000006'), true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  format('select public.mock_pay(%L::uuid)', current_setting('test.hiker2_booking')),
  'P0002', null, 'hiker 1: cannot pay someone else''s booking'
);

-- ── Staff of operator A ─────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000003","role":"authenticated"}';

select is(
  (select count(*)::int from public.bookings where expedition_id = 'f3000000-0000-4000-a000-000000000001'),
  2, 'staff A: sees both bookings on their trip'
);
select is(
  (select count(*)::int from public.participants p join public.bookings b on b.id = p.booking_id
    where b.expedition_id = 'f3000000-0000-4000-a000-000000000001'),
  3, 'staff A: sees the full manifest'
);
select is(
  (select count(*)::int from public.expeditions where id = 'f3000000-0000-4000-a000-000000000003'),
  0, 'staff A: cannot see operator B''s trips'
);
-- RLS skips rows the policy doesn't allow, so the update runs but changes nothing.
update public.expeditions set status = 'published' where id = 'f3000000-0000-4000-a000-000000000002';
select is(
  (select status::text from public.expeditions where id = 'f3000000-0000-4000-a000-000000000002'),
  'draft', 'staff A: cannot publish a draft (owners set up trips)'
);
select lives_ok(
  $$select public.advance_permit('f3000000-0000-4000-a000-000000000001', 'pamb_pending', 'LGU-123')$$,
  'staff A: advances the permit from LGU to PAMB'
);
select throws_ok(
  $$select public.advance_permit('f3000000-0000-4000-a000-000000000001', 'cleared')$$,
  '22023', null, 'staff A: cannot skip permit stages'
);

-- ── Owner of operator B (not verified) ──────────────────────────────────────

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000004","role":"authenticated"}';

select throws_ok(
  $$update public.expeditions set status = 'published' where id = 'f3000000-0000-4000-a000-000000000004'$$,
  '42501', null, 'owner B: cannot publish before verification'
);
select is(
  (select count(*)::int from public.bookings where expedition_id = 'f3000000-0000-4000-a000-000000000001'),
  0, 'owner B: cannot see operator A''s bookings'
);
select throws_ok(
  $$select public.advance_permit('f3000000-0000-4000-a000-000000000001', 'guide_pending')$$,
  'P0002', null, 'owner B: cannot touch operator A''s permit'
);
select throws_ok(
  $$select public.verify_operator('f1000000-0000-4000-a000-000000000002', 'verified')$$,
  '42501', null, 'owner B: cannot verify their own operator'
);

-- ── Admin ───────────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select lives_ok(
  $$select public.verify_operator('f1000000-0000-4000-a000-000000000002', 'verified', 'Documents checked')$$,
  'admin: verifies operator B'
);
select is(
  (select count(*)::int from public.audit_log
    where subject_id = 'f1000000-0000-4000-a000-000000000002' and action = 'operator.verification'),
  1, 'admin: verification is written to the audit log'
);

select * from finish();
rollback;
