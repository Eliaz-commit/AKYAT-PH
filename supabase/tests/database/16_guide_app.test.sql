-- Guides in the app: linking an account with a code, the trips and hiker list a guide
-- sees, checking groups in, and what stays off limits.

begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- 70…01 owner of A · 70…02 staff of A · 70…03 owner of B · 70…04 hiker · 70…05 guide
-- 70…06 someone with an expired code

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('70000000-0000-4000-a000-000000000001', 'owner-a@guide.local', 'authenticated', 'authenticated', '{"full_name":"Guide Owner A"}'),
  ('70000000-0000-4000-a000-000000000002', 'staff-a@guide.local', 'authenticated', 'authenticated', '{"full_name":"Guide Staff A"}'),
  ('70000000-0000-4000-a000-000000000003', 'owner-b@guide.local', 'authenticated', 'authenticated', '{"full_name":"Guide Owner B"}'),
  ('70000000-0000-4000-a000-000000000004', 'hiker@guide.local',   'authenticated', 'authenticated', '{"full_name":"Gina Hiker"}'),
  ('70000000-0000-4000-a000-000000000005', 'ana@guide.local',     'authenticated', 'authenticated', '{"full_name":"Ana Guide"}'),
  ('70000000-0000-4000-a000-000000000006', 'late@guide.local',    'authenticated', 'authenticated', '{"full_name":"Late Guide"}');

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('71000000-0000-4000-a000-000000000001', 'Guide Operator A', 'guide-operator-a', 'verified', '70000000-0000-4000-a000-000000000001'),
  ('71000000-0000-4000-a000-000000000002', 'Guide Operator B', 'guide-operator-b', 'verified', '70000000-0000-4000-a000-000000000003');
insert into public.operator_members (operator_id, user_id, role)
values ('71000000-0000-4000-a000-000000000001', '70000000-0000-4000-a000-000000000002', 'staff');
insert into public.guides (id, operator_id, full_name) values
  ('74000000-0000-4000-a000-000000000001', '71000000-0000-4000-a000-000000000001', 'Ana Guide'),
  ('74000000-0000-4000-a000-000000000002', '71000000-0000-4000-a000-000000000001', 'Ben Guide');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('72000000-0000-4000-a000-000000000001', 'guide-trail', 'Guide Trail', 'Mt. Guide', 'CAR', 'Benguet', 2000, 3, true);

-- E1 starts tomorrow (check-in is open) · E2 is later and has no guide
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('73000000-0000-4000-a000-000000000001', '72000000-0000-4000-a000-000000000001', '71000000-0000-4000-a000-000000000001',
   'Guide Trip', public.manila_today() + 1, public.manila_today() + 2, 10, 2000, 'published'),
  ('73000000-0000-4000-a000-000000000002', '72000000-0000-4000-a000-000000000001', '71000000-0000-4000-a000-000000000001',
   'Guide Later Trip', public.manila_today() + 10, public.manila_today() + 11, 10, 2000, 'published');

select set_config('test.one', '[{"full_name":"Gina Hiker","birthdate":"1990-05-05","emergency_contact_name":"Kin","emergency_contact_phone":"09170000051","is_booker":true}]', true);
select set_config('test.two', '[{"full_name":"Gina Hiker","birthdate":"1990-05-05","phone":"09170000050","emergency_contact_name":"Gil Hiker","emergency_contact_phone":"09170000051","is_booker":true},{"full_name":"Gabe Friend","birthdate":"2000-01-15","emergency_contact_name":"Kin","emergency_contact_phone":"09170000052"}]', true);

-- The hiker pays for two on E1 and holds one more (unpaid); they pay for one on E2.
set local role authenticated;
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000004","role":"authenticated"}';
select set_config('test.b1', (select id::text from public.hold_seats('73000000-0000-4000-a000-000000000001', current_setting('test.two')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b1')::uuid);
select public.hold_seats('73000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true);
select set_config('test.b3', (select id::text from public.hold_seats('73000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b3')::uuid);
reset role;
select set_config('test.fees', (
  select c.id::text from public.clearances c join public.participants p on p.id = c.participant_id
   where p.booking_id = current_setting('test.b1')::uuid and c.kind = 'fees' limit 1
), true);

-- ── Linking an account with a code ──────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000002","role":"authenticated"}';
select set_config('test.code', (select app_code from public.create_guide_code('74000000-0000-4000-a000-000000000001')), true);
select ok(current_setting('test.code') ~ '^[A-HJKMNP-Z2-9]{8}$', 'staff: makes an 8-character code for their guide');
select is(
  (select app_code_expires_at::date - current_date from public.guides where id = '74000000-0000-4000-a000-000000000001'),
  7, 'the code works for 7 days'
);
select throws_ok(
  $$update public.guides set user_id = '70000000-0000-4000-a000-000000000005' where id = '74000000-0000-4000-a000-000000000001'$$,
  '42501', null, 'staff: cannot link an account directly'
);

set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.create_guide_code('74000000-0000-4000-a000-000000000001')$$,
  'P0002', null, 'another operator''s owner: cannot make codes for A''s guides'
);
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  $$select public.create_guide_code('74000000-0000-4000-a000-000000000001')$$,
  'P0002', null, 'hiker: cannot make codes'
);

set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok($$select * from public.claim_guide_code('ZZZZZZZZ')$$, 'P0002', null, 'a wrong code doesn''t link');
select is(
  (select operator_name from public.claim_guide_code(
     lower(substr(current_setting('test.code'), 1, 4)) || ' - ' || lower(substr(current_setting('test.code'), 5)))),
  'Guide Operator A', 'guide: claims the code, typed in lowercase with a dash'
);
select is((select count(*)::int from public.guides), 1, 'guide: reads their own guide record');

reset role;
select is(
  (select user_id::text || ' ' || coalesce(app_code, 'no code') from public.guides where id = '74000000-0000-4000-a000-000000000001'),
  '70000000-0000-4000-a000-000000000005 no code', 'the record is linked and the code is used up'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000006","role":"authenticated"}';
select throws_ok(
  format('select * from public.claim_guide_code(%L)', current_setting('test.code')),
  'P0002', null, 'a used code doesn''t work again'
);
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  $$select public.create_guide_code('74000000-0000-4000-a000-000000000001')$$,
  '22023', null, 'no new code for a guide who already uses the app'
);

-- An expired code.
select set_config('test.old', (select app_code from public.create_guide_code('74000000-0000-4000-a000-000000000002')), true);
reset role;
update public.guides set app_code_expires_at = now() - interval '1 minute' where id = '74000000-0000-4000-a000-000000000002';
set local role authenticated;
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000006","role":"authenticated"}';
select throws_ok(
  format('select * from public.claim_guide_code(%L)', current_setting('test.old')),
  '22023', null, 'an expired code doesn''t link'
);

-- ── Before and after the permit names them ──────────────────────────────────

set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000005","role":"authenticated"}';
select is_empty('select * from public.guide_trips()', 'guide: no trips until a permit names them');
select throws_ok(
  $$select * from public.guide_manifest('73000000-0000-4000-a000-000000000001')$$,
  'P0002', null, 'guide: no hiker list for a trip they''re not on'
);

set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000002","role":"authenticated"}';
select public.advance_permit('73000000-0000-4000-a000-000000000001', 'pamb_pending', 'LGU-1');
select public.advance_permit('73000000-0000-4000-a000-000000000001', 'guide_pending', 'PAMB-1');
select public.advance_permit('73000000-0000-4000-a000-000000000001', 'cleared', null, '74000000-0000-4000-a000-000000000001');

set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000005","role":"authenticated"}';
select is(
  (select title from public.notifications where kind = 'guide_assigned'),
  'You''re guiding Guide Trail on ' || to_char(public.manila_today() + 1, 'Mon FMDD'),
  'guide: hears when a permit names them'
);
select is(
  (select concat_ws(' | ', title, operator_name, permit_stage, hikers, checked_in) from public.guide_trips()),
  'Guide Trip | Guide Operator A | cleared | 2 | 0', 'guide: sees the trip with its paid headcount'
);
select is(
  (select string_agg(concat_ws(' | ', full_name, age, coalesce(phone, '-'), emergency_contact_name, medical), ', '
                     order by is_booker desc)
     from public.guide_manifest('73000000-0000-4000-a000-000000000001')),
  concat_ws(' | ', 'Gina Hiker', extract(year from age(public.manila_today() + 1, '1990-05-05'::date))::int, '09170000050', 'Gil Hiker', 'missing')
  || ', ' ||
  concat_ws(' | ', 'Gabe Friend', extract(year from age(public.manila_today() + 1, '2000-01-15'::date))::int, '-', 'Kin', 'missing'),
  'guide: sees each paid hiker''s age, phone, emergency contact, and clearances; not the unpaid hold'
);
select is(
  (select count(*)::int from public.bookings) + (select count(*)::int from public.participants),
  0, 'guide: cannot read bookings or hikers directly'
);
select throws_ok(
  $$select * from public.guide_manifest('73000000-0000-4000-a000-000000000002')$$,
  'P0002', null, 'guide: no hiker list for another trip of the operator'
);

-- ── Checking in ─────────────────────────────────────────────────────────────

select is(
  (select status::text from public.check_in_booking(current_setting('test.b1')::uuid)),
  'checked_in', 'guide: checks a group in'
);
select is((select checked_in from public.guide_trips()), 2, 'the headcount shows them in');
select throws_ok(
  format('select public.check_in_booking(%L::uuid)', current_setting('test.b3')),
  'P0002', null, 'guide: cannot check in on a trip they''re not guiding'
);
select throws_ok(
  format('select public.review_clearance(%L::uuid, %L)', current_setting('test.fees'), 'verified'),
  'P0002', null, 'guide: cannot tick off clearances'
);
select throws_ok(
  $$select public.advance_permit('73000000-0000-4000-a000-000000000002', 'pamb_pending', 'LGU-2')$$,
  'P0002', null, 'guide: cannot move permits'
);

-- ── The list closes after the trip ──────────────────────────────────────────

reset role;
update public.expeditions set start_date = public.manila_today() - 6, end_date = public.manila_today() - 4
 where id = '73000000-0000-4000-a000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  $$select * from public.guide_manifest('73000000-0000-4000-a000-000000000001')$$,
  '22023', null, 'the hiker list closes 3 days after the trip'
);
select is((select count(*)::int from public.guide_trips()), 1, 'the trip itself stays in their history');

-- ── Taking access away ──────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000003","role":"authenticated"}';
select throws_ok(
  $$select public.revoke_guide_access('74000000-0000-4000-a000-000000000001')$$,
  'P0002', null, 'another operator''s owner: cannot take access away'
);
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000002","role":"authenticated"}';
select lives_ok($$select public.revoke_guide_access('74000000-0000-4000-a000-000000000001')$$,
  'staff: take the guide''s app access away');
set local request.jwt.claims to '{"sub":"70000000-0000-4000-a000-000000000005","role":"authenticated"}';
select is_empty('select * from public.guide_trips()', 'the guide no longer sees the trip');

-- ── Function privileges ─────────────────────────────────────────────────────

select ok(
  not has_function_privilege('anon', 'public.guide_trips()', 'execute')
  and not has_function_privilege('anon', 'public.claim_guide_code(text)', 'execute'),
  'anon: cannot use the guide functions'
);
select ok(
  not has_function_privilege('authenticated', 'public.is_trip_guide(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.new_guide_code()', 'execute')
  and not has_function_privilege('authenticated', 'public.notify_guide_assigned()', 'execute'),
  'authenticated: cannot call the guide internals'
);

select * from finish();
rollback;
