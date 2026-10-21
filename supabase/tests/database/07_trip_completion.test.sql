-- Trips end: the daily job completes finished trips and their bookings, and a finished
-- trip stays finished.

begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- b0…01 owner · b0…02 hiker 1 · b0…03 hiker 2

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('b0000000-0000-4000-a000-000000000001', 'owner@done.local',  'authenticated', 'authenticated', '{"full_name":"Done Owner"}'),
  ('b0000000-0000-4000-a000-000000000002', 'hiker1@done.local', 'authenticated', 'authenticated', '{"full_name":"Done Hiker 1"}'),
  ('b0000000-0000-4000-a000-000000000003', 'hiker2@done.local', 'authenticated', 'authenticated', '{"full_name":"Done Hiker 2"}');

insert into public.operators (id, name, slug, verification_status, created_by)
values ('b1000000-0000-4000-a000-000000000001', 'Done Operator', 'done-operator', 'verified',
        'b0000000-0000-4000-a000-000000000001');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('b2000000-0000-4000-a000-000000000001', 'done-trail', 'Done Trail', 'Mt. Done', 'CAR', 'Benguet', 2000, 3, true);

-- P ends up in the past with bookings · T ends today · D is an old draft · C an old
-- cancelled trip · F is still ahead
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('b3000000-0000-4000-a000-000000000001', 'b2000000-0000-4000-a000-000000000001', 'b1000000-0000-4000-a000-000000000001',
   'Done P', public.manila_today() + 10, public.manila_today() + 11, 10, 2000, 'published'),
  ('b3000000-0000-4000-a000-000000000002', 'b2000000-0000-4000-a000-000000000001', 'b1000000-0000-4000-a000-000000000001',
   'Done T', public.manila_today() - 1, public.manila_today(), 10, 2000, 'published'),
  ('b3000000-0000-4000-a000-000000000003', 'b2000000-0000-4000-a000-000000000001', 'b1000000-0000-4000-a000-000000000001',
   'Done D', public.manila_today() - 5, public.manila_today() - 4, 10, 2000, 'draft'),
  ('b3000000-0000-4000-a000-000000000004', 'b2000000-0000-4000-a000-000000000001', 'b1000000-0000-4000-a000-000000000001',
   'Done C', public.manila_today() - 5, public.manila_today() - 4, 10, 2000, 'cancelled'),
  ('b3000000-0000-4000-a000-000000000005', 'b2000000-0000-4000-a000-000000000001', 'b1000000-0000-4000-a000-000000000001',
   'Done F', public.manila_today() + 5, public.manila_today() + 6, 10, 2000, 'published');

select set_config('test.one', '[{"full_name":"Done Hiker","birthdate":"1993-03-03","emergency_contact_name":"Kin","emergency_contact_phone":"09170000007","is_booker":true}]', true);

-- On P: hiker 1 pays two bookings (b1, b2); hiker 2 holds one (b3) and cancels another (b4).
set local role authenticated;
set local request.jwt.claims to '{"sub":"b0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select set_config('test.b1', (select id::text from public.hold_seats('b3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b1')::uuid);
select set_config('test.b2', (select id::text from public.hold_seats('b3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b2')::uuid);

set local request.jwt.claims to '{"sub":"b0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select set_config('test.b3', (select id::text from public.hold_seats('b3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select set_config('test.b4', (select id::text from public.hold_seats('b3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.cancel_booking(current_setting('test.b4')::uuid, 'Changed plans');
reset role;

-- b2 checked in at the jump-off; then the trip happened: move it into the past.
update public.bookings set status = 'checked_in', checked_in_at = now() where id = current_setting('test.b2')::uuid;
update public.expeditions set start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id = 'b3000000-0000-4000-a000-000000000001';

-- Other past trips on the dev database close too, so count what's due.
select set_config('test.due', (
  select count(*)::text from public.expeditions where status = 'published' and end_date < public.manila_today()
), true);

-- ── Who runs it ─────────────────────────────────────────────────────────────

select ok(not has_function_privilege('authenticated', 'public.complete_finished_expeditions()', 'execute'),
  'authenticated: cannot run the completion job');
select ok(has_function_privilege('service_role', 'public.complete_finished_expeditions()', 'execute'),
  'service role: can run the completion job');
select results_eq(
  $$select schedule, command from cron.job where jobname = 'complete-finished-expeditions'$$,
  $$values ('5 16 * * *'::text, 'select public.complete_finished_expeditions()'::text)$$,
  'pg_cron runs it daily at 00:05 Manila'
);

-- ── A run ───────────────────────────────────────────────────────────────────

select is(public.complete_finished_expeditions(), current_setting('test.due')::int,
  'closes every published trip that ended before today');
select is((select status::text from public.expeditions where id = 'b3000000-0000-4000-a000-000000000001'), 'completed',
  'the finished trip is completed');
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'completed',
  'a paid booking completes');
select is(
  (select status::text || ' ' || (checked_in_at is not null)::text from public.bookings where id = current_setting('test.b2')::uuid),
  'completed true', 'a checked-in booking completes and keeps its check-in time'
);
select is((select status::text from public.bookings where id = current_setting('test.b3')::uuid), 'expired',
  'a hold the expiry job missed is released');
select is((select status::text from public.bookings where id = current_setting('test.b4')::uuid), 'cancelled',
  'a cancelled booking stays cancelled');
select is((select seats_taken from public.expeditions where id = 'b3000000-0000-4000-a000-000000000001'), 2,
  'seats count only the hikers who went');
select is((select status::text from public.expeditions where id = 'b3000000-0000-4000-a000-000000000002'), 'published',
  'a trip ending today stays open until tomorrow');
select is(
  (select string_agg(title || ' ' || status::text, ', ' order by title) from public.expeditions
    where id in ('b3000000-0000-4000-a000-000000000003', 'b3000000-0000-4000-a000-000000000004', 'b3000000-0000-4000-a000-000000000005')),
  'Done C cancelled, Done D draft, Done F published',
  'drafts, cancelled trips, and trips ahead are untouched'
);
select is(public.complete_finished_expeditions(), 0, 'a second run finds nothing to close');

-- ── A finished trip stays finished ──────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"b0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$update public.expeditions set status = 'completed' where id = 'b3000000-0000-4000-a000-000000000005'$$,
  '42501', null, 'owner: cannot mark a trip completed by hand'
);
select throws_ok(
  $$select public.cancel_expedition('b3000000-0000-4000-a000-000000000001', 'Too late')$$,
  '22023', null, 'owner: cannot cancel a completed trip'
);
select throws_ok(
  $$select public.cancel_expedition('b3000000-0000-4000-a000-000000000004', 'Again')$$,
  '22023', null, 'owner: cannot cancel a cancelled trip again'
);
select throws_ok(
  $$select public.advance_permit('b3000000-0000-4000-a000-000000000001', 'pamb_pending', 'LGU-1')$$,
  '22023', null, 'owner: cannot move the permit of a completed trip'
);

set local request.jwt.claims to '{"sub":"b0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  format('select public.cancel_booking(%L::uuid)', current_setting('test.b1')),
  '22023', null, 'hiker: cannot cancel a completed booking'
);

select * from finish();
rollback;
