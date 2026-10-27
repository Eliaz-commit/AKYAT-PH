-- Trip check-out and overdue alerts: who can check a group out, when an alert goes out,
-- who hears it, and that it goes out once.

begin;
create extension if not exists pgtap with schema extensions;
select plan(16);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- a8…01 owner · a8…02 staff · a8…03 guide (app) · a8…04 hiker · a8…05 admin

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('a8000000-0000-4000-a000-000000000001', 'owner@checkout.local', 'authenticated', 'authenticated', '{"full_name":"Out Owner"}'),
  ('a8000000-0000-4000-a000-000000000002', 'staff@checkout.local', 'authenticated', 'authenticated', '{"full_name":"Out Staff"}'),
  ('a8000000-0000-4000-a000-000000000003', 'guide@checkout.local', 'authenticated', 'authenticated', '{"full_name":"Out Guide"}'),
  ('a8000000-0000-4000-a000-000000000004', 'hiker@checkout.local', 'authenticated', 'authenticated', '{"full_name":"Out Hiker"}'),
  ('a8000000-0000-4000-a000-000000000005', 'admin@checkout.local', 'authenticated', 'authenticated', '{"full_name":"Out Admin"}');
update public.profiles set is_admin = true where id = 'a8000000-0000-4000-a000-000000000005';

insert into public.operators (id, name, slug, verification_status, created_by)
values ('a8100000-0000-4000-a000-000000000001', 'Checkout Operator', 'checkout-operator', 'verified',
        'a8000000-0000-4000-a000-000000000001');
insert into public.operator_members (operator_id, user_id, role)
values ('a8100000-0000-4000-a000-000000000001', 'a8000000-0000-4000-a000-000000000002', 'staff');
insert into public.guides (id, operator_id, full_name, user_id)
values ('a8400000-0000-4000-a000-000000000001', 'a8100000-0000-4000-a000-000000000001', 'Out Guide',
        'a8000000-0000-4000-a000-000000000003');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('a8200000-0000-4000-a000-000000000001', 'checkout-trail', 'Checkout Trail', 'Mt. Out', 'CAR', 'Benguet', 2000, 3, true);
-- 01 runs today with a check-in · 02 also runs today but nobody checked in
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('a8300000-0000-4000-a000-000000000001', 'a8200000-0000-4000-a000-000000000001', 'a8100000-0000-4000-a000-000000000001',
   'Checkout Trip', public.manila_today() + 1, public.manila_today() + 1, 10, 2000, 'published'),
  ('a8300000-0000-4000-a000-000000000002', 'a8200000-0000-4000-a000-000000000001', 'a8100000-0000-4000-a000-000000000001',
   'Quiet Trip', public.manila_today() + 1, public.manila_today() + 1, 10, 2000, 'published');

select set_config('test.party', '[{"full_name":"Out Hiker","birthdate":"1995-05-05","emergency_contact_name":"Kin","emergency_contact_phone":"09170000061","is_booker":true}]', true);
set local role authenticated;
set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000004","role":"authenticated"}';
select set_config('test.booking', (select id::text from public.hold_seats('a8300000-0000-4000-a000-000000000001', current_setting('test.party')::jsonb, true)), true);
select public.mock_pay(current_setting('test.booking')::uuid);
reset role;

update public.permits set stage = 'cleared', guide_id = 'a8400000-0000-4000-a000-000000000001'
 where expedition_id = 'a8300000-0000-4000-a000-000000000001';
update public.expeditions set start_date = public.manila_today(), end_date = public.manila_today()
 where id in ('a8300000-0000-4000-a000-000000000001', 'a8300000-0000-4000-a000-000000000002');

-- ── Privileges and the default deadline ─────────────────────────────────────

select ok(not has_function_privilege('anon', 'public.mark_group_returned(uuid, boolean)', 'execute'),
  'anon: cannot check a group out');
select ok(not has_function_privilege('authenticated', 'public.alert_overdue_trips()', 'execute'),
  'hikers and staff cannot send overdue alerts');
select is(public.trip_return_deadline(null, '2026-11-01'), '2026-11-01 12:00:00+00'::timestamptz,
  'without a planned return, a trip is due back at 8:00 PM Manila on its last day');

-- ── Checking out ────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok($$select public.mark_group_returned('a8300000-0000-4000-a000-000000000001')$$,
  'P0002', null, 'a hiker cannot check the group out');

set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok($$select public.mark_group_returned('a8300000-0000-4000-a000-000000000001')$$,
  '22023', null, 'staff: a group that never checked in cannot check out');
set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000001","role":"authenticated"}';
select lives_ok($$update public.expeditions set return_by = now() - interval '3 hours'
                  where id in ('a8300000-0000-4000-a000-000000000001', 'a8300000-0000-4000-a000-000000000002')$$,
  'owner: sets the planned return');
set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000002","role":"authenticated"}';
select lives_ok(format('select public.check_in_booking(%L)', current_setting('test.booking')),
  'staff: check the group in');

set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select checked_in from public.trip_return_status('a8300000-0000-4000-a000-000000000001')), 1,
  'guide: sees how many checked in');

-- ── The overdue alert ───────────────────────────────────────────────────────

reset role;
-- pg_cron runs with nobody signed in.
set local role service_role;
set local request.jwt.claims to '{"role":"service_role"}';
select is(public.alert_overdue_trips(), 1, 'one overdue group is alerted; the trip nobody started is not');
select is(public.alert_overdue_trips(), 0, 'each trip is alerted once');
reset role;

select is(
  (select string_agg(n.user_id::text || ' ' || n.link, ',' order by n.user_id)
     from public.notifications n where n.kind = 'trip_overdue'
      and n.user_id in ('a8000000-0000-4000-a000-000000000001', 'a8000000-0000-4000-a000-000000000002',
                        'a8000000-0000-4000-a000-000000000003', 'a8000000-0000-4000-a000-000000000004',
                        'a8000000-0000-4000-a000-000000000005')),
  'a8000000-0000-4000-a000-000000000001 /operator/expeditions/a8300000-0000-4000-a000-000000000001,'
  'a8000000-0000-4000-a000-000000000002 /operator/expeditions/a8300000-0000-4000-a000-000000000001,'
  'a8000000-0000-4000-a000-000000000003 /account,'
  'a8000000-0000-4000-a000-000000000005 /admin',
  'the owner, staff, guide, and admin are alerted; the hiker is not'
);
select is((select count(*)::int from public.expeditions
            where id = 'a8300000-0000-4000-a000-000000000002' and overdue_alerted_at is not null), 0,
  'a trip nobody checked in for raises no alert');

-- ── Back safe ───────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000003","role":"authenticated"}';
select lives_ok($$select public.mark_group_returned('a8300000-0000-4000-a000-000000000001')$$,
  'guide: checks the group out');
select ok((select returned_at is not null from public.trip_return_status('a8300000-0000-4000-a000-000000000001')),
  'the trip shows as back');
reset role;
select is(
  (select count(*)::int from public.notifications
    where kind = 'trip_returned' and user_id = 'a8000000-0000-4000-a000-000000000001'),
  1,
  'everyone alerted hears the group is back'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"a8000000-0000-4000-a000-000000000002","role":"authenticated"}';
select lives_ok($$select public.mark_group_returned('a8300000-0000-4000-a000-000000000001', false)$$,
  'staff: can undo a check-out made by mistake');

select * from finish();
rollback;
