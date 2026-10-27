-- Operator, catalog, clearance, trip-cancellation, and medical-file rules, plus
-- which functions each client role may call.

begin;
create extension if not exists pgtap with schema extensions;
select plan(42);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- d0…01 owner of A · d0…02 staff of A · d0…03 owner of B · d0…04 hiker 1 · d0…05 hiker 2

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('d0000000-0000-4000-a000-000000000001', 'owner-a@ops.local', 'authenticated', 'authenticated', '{"full_name":"Ops Owner A"}'),
  ('d0000000-0000-4000-a000-000000000002', 'staff-a@ops.local', 'authenticated', 'authenticated', '{"full_name":"Ops Staff A"}'),
  ('d0000000-0000-4000-a000-000000000003', 'owner-b@ops.local', 'authenticated', 'authenticated', '{"full_name":"Ops Owner B"}'),
  ('d0000000-0000-4000-a000-000000000004', 'hiker1@ops.local',  'authenticated', 'authenticated', '{"full_name":"Ops Hiker 1"}'),
  ('d0000000-0000-4000-a000-000000000005', 'hiker2@ops.local',  'authenticated', 'authenticated', '{"full_name":"Ops Hiker 2"}');

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('d1000000-0000-4000-a000-000000000001', 'Ops Operator A', 'ops-operator-a', 'verified', 'd0000000-0000-4000-a000-000000000001'),
  ('d1000000-0000-4000-a000-000000000002', 'Ops Operator B', 'ops-operator-b', 'verified', 'd0000000-0000-4000-a000-000000000003');
insert into public.operator_members (operator_id, user_id, role)
values ('d1000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-a000-000000000002', 'staff');
insert into public.guides (operator_id, full_name)
values ('d1000000-0000-4000-a000-000000000001', 'Ops Guide');

insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published) values
  ('d2000000-0000-4000-a000-000000000001', 'ops-open',   'Ops Open',   'Mt. Open',   'CAR', 'Benguet', 2000, 3, true),
  ('d2000000-0000-4000-a000-000000000002', 'ops-hidden', 'Ops Hidden', 'Mt. Hidden', 'CAR', 'Benguet', 1500, 2, false);
insert into public.waypoints (trail_id, kind, name) values
  ('d2000000-0000-4000-a000-000000000001', 'summit', 'Open Summit'),
  ('d2000000-0000-4000-a000-000000000002', 'summit', 'Hidden Summit');

-- E1 keeps running · E2 gets cancelled by the operator
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('d3000000-0000-4000-a000-000000000001', 'd2000000-0000-4000-a000-000000000001', 'd1000000-0000-4000-a000-000000000001',
   'Ops Trip 1', public.manila_today() + 10, public.manila_today() + 11, 10, 3000, 'published'),
  ('d3000000-0000-4000-a000-000000000002', 'd2000000-0000-4000-a000-000000000001', 'd1000000-0000-4000-a000-000000000001',
   'Ops Trip 2', public.manila_today() + 20, public.manila_today() + 21, 10, 3000, 'published');

select set_config('test.one', '[{"full_name":"Ops Hiker","birthdate":"1994-04-04","emergency_contact_name":"Kin","emergency_contact_phone":"09170000008","is_booker":true}]', true);

-- Hiker 1: confirmed on E1 (b1) and E2 (b2). Hiker 2: held on E2 (b3).
set local role authenticated;
set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select set_config('test.b1', (select id::text from public.hold_seats('d3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b1')::uuid);
select set_config('test.b2', (select id::text from public.hold_seats('d3000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b2')::uuid);
select set_config('test.p1', (select id::text from public.participants where booking_id = current_setting('test.b1')::uuid), true);
select set_config('test.p2', (select id::text from public.participants where booking_id = current_setting('test.b2')::uuid), true);
select set_config('test.file1', current_setting('test.b1') || '/' || current_setting('test.p1') || '/cert.pdf', true);
select public.submit_medical_clearance(current_setting('test.p1')::uuid, current_setting('test.file1'));
select set_config('test.c1', (select id::text from public.clearances where participant_id = current_setting('test.p1')::uuid and kind = 'medical'), true);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select set_config('test.b3', (select id::text from public.hold_seats('d3000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
reset role;

-- ── Function privileges ─────────────────────────────────────────────────────

select is_empty(
  $$select p.oid::regprocedure::text
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
       and has_function_privilege('anon', p.oid, 'execute')
       and p.proname not in ('is_admin', 'is_operator_member', 'operator_is_verified', 'has_booking_on',
                             -- The community is public: its policy helpers and read-only views.
                             'is_blocked_by', 'is_group_member', 'public_profile', 'group_detail')$$,
  'anon: can call no security-definer function beyond the public policy helpers and community reads'
);
select ok(not has_function_privilege('authenticated', 'public.parse_medical_path(text)', 'execute'),
  'authenticated: cannot call parse_medical_path');
select ok(not has_function_privilege('authenticated', 'public.handle_new_user()', 'execute'),
  'authenticated: cannot call trigger functions');
select ok(not has_function_privilege('authenticated', 'public.confirm_booking_payment(uuid, text, text, numeric)', 'execute'),
  'authenticated: cannot confirm payments (service role only)');

-- ── Operator registration (hiker 2) ─────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000005","role":"authenticated"}';

select lives_ok(
  $$insert into public.operators (name, slug) values ('Brand New Treks', 'brand-new-treks')$$,
  'hiker: registers an operator'
);
select is(
  (select m.role::text from public.operator_members m join public.operators o on o.id = m.operator_id
    where o.slug = 'brand-new-treks' and m.user_id = 'd0000000-0000-4000-a000-000000000005'),
  'owner', 'registrant becomes its owner'
);
select is((select verification_status::text from public.operators where slug = 'brand-new-treks'), 'pending',
  'new operator starts pending');
select throws_ok(
  $$insert into public.operators (name, slug, verification_status) values ('Self Verified', 'self-verified', 'verified')$$,
  '42501', null, 'hiker: cannot register an operator as verified'
);
select throws_ok(
  $$update public.operators set verification_status = 'verified' where slug = 'brand-new-treks'$$,
  '42501', null, 'owner: cannot verify their own operator'
);
select throws_ok(
  $$insert into public.operator_members (operator_id, user_id, role)
    values ('d1000000-0000-4000-a000-000000000001', 'd0000000-0000-4000-a000-000000000005', 'owner')$$,
  '42501', null, 'hiker: cannot join another operator'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.operators where slug = 'brand-new-treks'), 0,
  'other users: cannot see a pending operator');

-- ── Guides ──────────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.guides where operator_id = 'd1000000-0000-4000-a000-000000000001'), 0,
  'other operator: cannot see A''s guides');
select throws_ok(
  $$insert into public.guides (operator_id, full_name) values ('d1000000-0000-4000-a000-000000000001', 'Poached Guide')$$,
  '42501', null, 'other operator: cannot add guides to A'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select lives_ok(
  $$insert into public.guides (operator_id, full_name) values ('d1000000-0000-4000-a000-000000000001', 'Second Guide')$$,
  'staff: adds a guide'
);
select is((select count(*)::int from public.guides where operator_id = 'd1000000-0000-4000-a000-000000000001'), 2,
  'staff: sees their operator''s guides');

-- ── Waypoints ───────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  $$insert into public.waypoints (trail_id, kind, name) values ('d2000000-0000-4000-a000-000000000001', 'camp', 'Fake Camp')$$,
  '42501', null, 'hiker: cannot add waypoints'
);

reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is(
  (select array_agg(name order by name) from public.waypoints
    where trail_id in ('d2000000-0000-4000-a000-000000000001', 'd2000000-0000-4000-a000-000000000002')),
  array['Open Summit'], 'anon: sees waypoints of published trails only'
);
select is((select count(*)::int from storage.objects where bucket_id = 'medical-files'), 0,
  'anon: sees no medical files');
reset role;

-- ── Clearance review ────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  format('select public.review_clearance(%L::uuid, %L)', current_setting('test.c1'), 'verified'),
  'P0002', null, 'hiker: cannot verify their own clearance'
);
select throws_ok(
  format('update public.clearances set status = %L where id = %L::uuid', 'verified', current_setting('test.c1')),
  '42501', null, 'hiker: cannot write clearances directly'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select throws_ok(
  format('select public.review_clearance(%L::uuid, %L)', current_setting('test.c1'), 'verified'),
  'P0002', null, 'other operator: cannot review A''s clearances'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  format('select public.review_clearance(%L::uuid, %L)', current_setting('test.c1'), 'submitted'),
  '22023', null, 'staff: cannot mark a clearance submitted'
);
select lives_ok(
  format('select public.review_clearance(%L::uuid, %L)', current_setting('test.c1'), 'verified'),
  'staff: verifies a medical certificate'
);
select is(
  (select status::text || ' by ' || reviewed_by::text from public.clearances where id = current_setting('test.c1')::uuid),
  'verified by d0000000-0000-4000-a000-000000000002', 'verification records the reviewer'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  format('select public.submit_medical_clearance(%L::uuid, %L)', current_setting('test.p1'), current_setting('test.file1')),
  '22023', null, 'hiker: cannot replace a verified certificate'
);

-- ── Medical files in storage ────────────────────────────────────────────────

select lives_ok(
  format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'medical-files', current_setting('test.file1')),
  'booker: uploads into their participant''s folder'
);
select throws_ok(
  format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'medical-files',
         current_setting('test.b1') || '/' || gen_random_uuid() || '/cert.pdf'),
  '42501', null, 'booker: cannot upload for a participant not on the booking'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('medical-files', 'cert.pdf')$$,
  '42501', null, 'booker: cannot upload outside the <booking>/<participant>/ layout'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'medical-files',
         current_setting('test.b1') || '/' || current_setting('test.p1') || '/fake.pdf'),
  '42501', null, 'another hiker: cannot upload into someone else''s booking'
);
select is((select count(*)::int from storage.objects where bucket_id = 'medical-files' and name = current_setting('test.file1')), 0,
  'another hiker: cannot see the file');

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'medical-files' and name = current_setting('test.file1')), 0,
  'other operator: cannot see the file');

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'medical-files' and name = current_setting('test.file1')), 1,
  'staff: can read the file');

-- ── Operator cancels a trip ─────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  $$select public.cancel_expedition('d3000000-0000-4000-a000-000000000002', 'Not mine to cancel')$$,
  'P0002', null, 'hiker: cannot cancel a trip'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.cancel_expedition('d3000000-0000-4000-a000-000000000002', 'Not mine to cancel')$$,
  'P0002', null, 'other operator: cannot cancel A''s trip'
);

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$select public.cancel_expedition('d3000000-0000-4000-a000-000000000002', '  ')$$,
  '22023', null, 'owner: must give a reason'
);
select lives_ok(
  $$select public.cancel_expedition('d3000000-0000-4000-a000-000000000002', 'Typhoon signal no. 2')$$,
  'owner: cancels the trip'
);
select is((select status::text from public.expeditions where id = 'd3000000-0000-4000-a000-000000000002'), 'cancelled',
  'trip is cancelled');
select is((select status::text from public.bookings where id = current_setting('test.b2')::uuid), 'refunded',
  'paid booking is refunded');
select is((select status::text from public.bookings where id = current_setting('test.b3')::uuid), 'cancelled',
  'unpaid hold is cancelled');
select is((select seats_taken from public.expeditions where id = 'd3000000-0000-4000-a000-000000000002'), 0,
  'all seats are released');
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'confirmed',
  'bookings on other trips are untouched');

set local request.jwt.claims to '{"sub":"d0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'medical-files',
         current_setting('test.b2') || '/' || current_setting('test.p2') || '/cert.pdf'),
  '42501', null, 'booker: cannot upload to a refunded booking'
);

select * from finish();
rollback;
