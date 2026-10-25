-- Account deletion: what blocks it, what goes, and what the operator keeps.

begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- c0…01 hiker who deletes · c0…02 hiker with a paid trip ahead · c0…03 only owner
-- c0…04 staff · c0…05 second owner (joins later)

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('c0000000-0000-4000-a000-000000000001', 'leaving@delete.local', 'authenticated', 'authenticated', '{"full_name":"Lea Leaving"}'),
  ('c0000000-0000-4000-a000-000000000002', 'paid@delete.local',    'authenticated', 'authenticated', '{"full_name":"Pia Paid"}'),
  ('c0000000-0000-4000-a000-000000000003', 'owner@delete.local',   'authenticated', 'authenticated', '{"full_name":"Oli Owner"}'),
  ('c0000000-0000-4000-a000-000000000004', 'staff@delete.local',   'authenticated', 'authenticated', '{"full_name":"Sam Staff"}'),
  ('c0000000-0000-4000-a000-000000000005', 'second@delete.local',  'authenticated', 'authenticated', '{"full_name":"Cy Second"}');

insert into public.operators (id, name, slug, verification_status, created_by)
values ('c1000000-0000-4000-a000-000000000001', 'Delete Operator', 'delete-operator', 'verified',
        'c0000000-0000-4000-a000-000000000003');
insert into public.operator_members (operator_id, user_id, role)
values ('c1000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-000000000004', 'staff');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('c2000000-0000-4000-a000-000000000001', 'delete-trail', 'Delete Trail', 'Mt. Delete', 'CAR', 'Benguet', 2000, 3, true);
-- A is ahead · B gets done
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('c3000000-0000-4000-a000-000000000001', 'c2000000-0000-4000-a000-000000000001', 'c1000000-0000-4000-a000-000000000001',
   'Delete Trip A', public.manila_today() + 10, public.manila_today() + 11, 10, 2000, 'published'),
  ('c3000000-0000-4000-a000-000000000002', 'c2000000-0000-4000-a000-000000000001', 'c1000000-0000-4000-a000-000000000001',
   'Delete Trip B', public.manila_today() + 12, public.manila_today() + 13, 10, 2000, 'published');

select set_config('test.one', '[{"full_name":"Lea Leaving","birthdate":"1995-05-05","emergency_contact_name":"Kin","emergency_contact_phone":"09170000021","is_booker":true}]', true);
select set_config('test.two', '[{"full_name":"Lea Leaving","birthdate":"1995-05-05","emergency_contact_name":"Kin","emergency_contact_phone":"09170000021","is_booker":true},{"full_name":"Lea Friend","birthdate":"1996-06-06","emergency_contact_name":"Kin","emergency_contact_phone":"09170000022"}]', true);

set local role authenticated;
-- The leaving hiker pays for B (done) and holds two seats on A (unpaid).
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select set_config('test.done', (select id::text from public.hold_seats('c3000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.done')::uuid);
select set_config('test.held', (select id::text from public.hold_seats('c3000000-0000-4000-a000-000000000001', current_setting('test.two')::jsonb, true)), true);
-- The other hiker pays for A.
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select set_config('test.paid', (select id::text from public.hold_seats('c3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.paid')::uuid);
reset role;

-- B happened; the leaving hiker reviewed it and saved a plant.
update public.bookings set status = 'completed' where id = current_setting('test.done')::uuid;
update public.expeditions set status = 'completed', start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id = 'c3000000-0000-4000-a000-000000000002';
insert into public.plant_finds (user_id, photo_path, scientific_name, score)
values ('c0000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-000000000001/fern.jpg', 'Dicranopteris linearis', 0.9);

set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select public.submit_review(current_setting('test.done')::uuid, 5, 'Lovely trip');
reset role;

-- ── Who may call it ─────────────────────────────────────────────────────────

select ok(not has_function_privilege('anon', 'public.delete_my_account()', 'execute'),
  'anon: cannot call delete_my_account');
select ok(has_function_privilege('authenticated', 'public.delete_my_account()', 'execute')
      and has_function_privilege('authenticated', 'public.account_deletion_blockers()', 'execute'),
  'authenticated: may check and delete their own account');

-- ── What blocks it ──────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select string_agg(reason || ': ' || label, ', ') from public.account_deletion_blockers()),
  'paid_booking: Delete Trip A', 'a paid trip ahead blocks deletion');
select throws_ok('select public.delete_my_account()', '22023', null,
  'hiker with a paid trip ahead: cannot delete yet');

set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select string_agg(reason || ': ' || label, ', ') from public.account_deletion_blockers()),
  'only_owner: Delete Operator', 'being the only owner blocks deletion');
select throws_ok('select public.delete_my_account()', '22023', null,
  'only owner: cannot delete yet');

set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select is_empty('select * from public.account_deletion_blockers()', 'staff: nothing blocks them');

set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is_empty('select * from public.account_deletion_blockers()',
  'an unpaid hold and a finished trip don''t block deletion');

-- ── Deleting ────────────────────────────────────────────────────────────────

select lives_ok('select public.delete_my_account()', 'hiker: deletes their account');
reset role;

select is((select count(*)::int from auth.users where id = 'c0000000-0000-4000-a000-000000000001'), 0,
  'the sign-in account is gone');
select is((select count(*)::int from public.profiles where id = 'c0000000-0000-4000-a000-000000000001'), 0,
  'the profile is gone');
select is(
  (select booker_id is null and status = 'completed' from public.bookings where id = current_setting('test.done')::uuid),
  true, 'the finished booking stays for the operator, without a booker'
);
select is((select count(*)::int from public.payments where booking_id = current_setting('test.done')::uuid and status = 'succeeded'), 1,
  'its payment stays');
select is(
  (select count(*)::int from public.participants
    where booking_id in (current_setting('test.done')::uuid, current_setting('test.held')::uuid)),
  0, 'every hiker''s details on their bookings are gone'
);
select is((select status::text from public.bookings where id = current_setting('test.held')::uuid), 'cancelled',
  'the unpaid hold is cancelled');
select is((select seats_taken from public.expeditions where id = 'c3000000-0000-4000-a000-000000000001'), 1,
  'its seats go back on sale');
select is(
  (select count(*)::int from public.reviews where booking_id = current_setting('test.done')::uuid)
  + (select count(*)::int from public.plant_finds where user_id = 'c0000000-0000-4000-a000-000000000001')
  + (select count(*)::int from public.notifications where user_id = 'c0000000-0000-4000-a000-000000000001'),
  0, 'their review, plant finds, and notifications are gone'
);
select is(
  (select detail ->> 'bookings_kept' from public.audit_log
    where action = 'account.deleted' and subject_id = 'c0000000-0000-4000-a000-000000000001'),
  '2', 'the deletion is logged, without a name'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.bookings where id = current_setting('test.done')::uuid), 1,
  'staff: still see the finished booking');

-- ── The owner hands over first ──────────────────────────────────────────────

reset role;
insert into public.operator_members (operator_id, user_id, role)
values ('c1000000-0000-4000-a000-000000000001', 'c0000000-0000-4000-a000-000000000005', 'owner');

set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is_empty('select * from public.account_deletion_blockers()', 'owner with a co-owner: nothing blocks them');
select lives_ok('select public.delete_my_account()', 'owner with a co-owner: deletes their account');
reset role;
select is(
  (select string_agg(user_id::text || ' ' || role::text, ', ') from public.operator_members
    where operator_id = 'c1000000-0000-4000-a000-000000000001' and role = 'owner'),
  'c0000000-0000-4000-a000-000000000005 owner', 'the operator keeps its other owner'
);

-- ── The paid hiker cancels first ────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"c0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select public.cancel_booking(current_setting('test.paid')::uuid, 'Leaving AkyatPH');
select is_empty('select * from public.account_deletion_blockers()', 'after cancelling, nothing blocks them');
select lives_ok('select public.delete_my_account()', 'and they delete their account');

select * from finish();
rollback;
