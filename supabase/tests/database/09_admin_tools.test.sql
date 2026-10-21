-- Admin tools: trail photos, the audit trail for catalog edits, and admin refunds.

begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- 90…01 admin · 90…02 operator owner · 90…03 hiker

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('90000000-0000-4000-a000-000000000001', 'admin@tools.local', 'authenticated', 'authenticated', '{"full_name":"Tools Admin"}'),
  ('90000000-0000-4000-a000-000000000002', 'owner@tools.local', 'authenticated', 'authenticated', '{"full_name":"Tools Owner"}'),
  ('90000000-0000-4000-a000-000000000003', 'hiker@tools.local', 'authenticated', 'authenticated', '{"full_name":"Tools Hiker"}');
update public.profiles set is_admin = true where id = '90000000-0000-4000-a000-000000000001';

insert into public.operators (id, name, slug, verification_status, created_by)
values ('91000000-0000-4000-a000-000000000001', 'Tools Operator', 'tools-operator', 'verified',
        '90000000-0000-4000-a000-000000000002');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('92000000-0000-4000-a000-000000000001', 'tools-trail', 'Tools Trail', 'Mt. Tools', 'CAR', 'Benguet', 2000, 3, true);
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status)
values ('93000000-0000-4000-a000-000000000001', '92000000-0000-4000-a000-000000000001', '91000000-0000-4000-a000-000000000001',
        'Tools Trip', public.manila_today() + 10, public.manila_today() + 11, 10, 2500, 'published');

select set_config('test.one', '[{"full_name":"Tools Hiker","birthdate":"1996-06-06","emergency_contact_name":"Kin","emergency_contact_phone":"09170000006","is_booker":true}]', true);

-- The hiker pays for one booking.
set local role authenticated;
set local request.jwt.claims to '{"sub":"90000000-0000-4000-a000-000000000003","role":"authenticated"}';
select set_config('test.b1', (select id::text from public.hold_seats('93000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b1')::uuid);

-- ── Trail photos ────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"90000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$update public.trails set photo_path = 'somewhere-else/cover.jpg' where id = '92000000-0000-4000-a000-000000000001'$$,
  '23514', null, 'a trail photo must sit in the trail''s own folder'
);
select lives_ok(
  $$update public.trails set photo_path = '92000000-0000-4000-a000-000000000001/cover.jpg'
     where id = '92000000-0000-4000-a000-000000000001'$$,
  'admin: sets a trail photo'
);

set local request.jwt.claims to '{"sub":"90000000-0000-4000-a000-000000000003","role":"authenticated"}';
update public.trails set photo_path = null where id = '92000000-0000-4000-a000-000000000001';
select is((select photo_path from public.trails where id = '92000000-0000-4000-a000-000000000001'),
  '92000000-0000-4000-a000-000000000001/cover.jpg', 'hiker: cannot change a trail');

-- ── Audit trail for catalog edits ───────────────────────────────────────────

select is((select count(*)::int from public.audit_log), 0, 'hiker: cannot read the audit log');

set local request.jwt.claims to '{"sub":"90000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is(
  (select actor_id::text || ' ' || (detail -> 'changed')::text from public.audit_log
    where subject_id = '92000000-0000-4000-a000-000000000001' and action = 'trail.updated'),
  '90000000-0000-4000-a000-000000000001 ["photo_path"]',
  'an admin''s trail edit is logged with who and which fields'
);

select lives_ok(
  $$insert into public.waypoints (trail_id, kind, name) values ('92000000-0000-4000-a000-000000000001', 'camp', 'Tools Camp')$$,
  'admin: adds a waypoint'
);
select is(
  (select detail ->> 'trail_id' from public.audit_log where action = 'waypoint.created' and detail ->> 'name' = 'Tools Camp'),
  '92000000-0000-4000-a000-000000000001', 'a new waypoint is logged against its trail'
);
update public.trails set name = 'Tools Trail' where id = '92000000-0000-4000-a000-000000000001';
select is(
  (select count(*)::int from public.audit_log where subject_id = '92000000-0000-4000-a000-000000000001'),
  1, 'an update that changes nothing isn''t logged'
);

-- Seeds and migrations run with no signed-in user.
reset role;
select set_config('request.jwt.claims', '', true);
update public.trails set summary = 'Seeded summary' where id = '92000000-0000-4000-a000-000000000001';
select is(
  (select count(*)::int from public.audit_log where subject_id = '92000000-0000-4000-a000-000000000001'),
  1, 'edits without a signed-in user (seeds) aren''t logged'
);

-- ── Admin refunds ───────────────────────────────────────────────────────────

select ok(has_function_privilege('authenticated', 'public.admin_cancel_booking(uuid, text)', 'execute'),
  'authenticated: may call admin_cancel_booking (it checks for an admin)');

set local role authenticated;
set local request.jwt.claims to '{"sub":"90000000-0000-4000-a000-000000000003","role":"authenticated"}';
select throws_ok(
  format('select public.admin_cancel_booking(%L::uuid, %L)', current_setting('test.b1'), 'Refund me'),
  '42501', null, 'hiker: cannot use the admin refund'
);

set local request.jwt.claims to '{"sub":"90000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  format('select public.admin_cancel_booking(%L::uuid, %L)', current_setting('test.b1'), 'Refund them'),
  '42501', null, 'operator: cannot use the admin refund'
);

set local request.jwt.claims to '{"sub":"90000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  format('select public.admin_cancel_booking(%L::uuid, %L)', current_setting('test.b1'), '  '),
  '22023', null, 'admin: must give a reason'
);
select is(
  (select status::text from public.admin_cancel_booking(current_setting('test.b1')::uuid, 'Hiker fell ill; operator agreed')),
  'refunded', 'admin: cancels a paid booking and refunds it'
);
select is(
  (select detail ->> 'from' || ' > ' || (detail ->> 'to') || ': ' || (detail ->> 'reason') from public.audit_log
    where subject_id = current_setting('test.b1')::uuid and action = 'booking.cancelled'),
  'confirmed > refunded: Hiker fell ill; operator agreed', 'the refund is logged with its reason'
);
select is((select seats_taken from public.expeditions where id = '93000000-0000-4000-a000-000000000001'), 0,
  'the seat goes back on sale');
select throws_ok(
  format('select public.admin_cancel_booking(%L::uuid, %L)', current_setting('test.b1'), 'Again'),
  '22023', null, 'a refunded booking cannot be refunded twice'
);

select * from finish();
rollback;
