-- Payouts: worked out when a trip completes, seen by owners and admins only, paid by an
-- admin with a transfer reference, at the commission rate in force when the trip ended.

begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- f0…01 owner of A · f0…02 staff of A · f0…03 owner of B · f0…04 hiker · f0…05 admin

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('f0000000-0000-4000-a000-000000000001', 'owner-a@payout.local', 'authenticated', 'authenticated', '{"full_name":"Payout Owner A"}'),
  ('f0000000-0000-4000-a000-000000000002', 'staff-a@payout.local', 'authenticated', 'authenticated', '{"full_name":"Payout Staff A"}'),
  ('f0000000-0000-4000-a000-000000000003', 'owner-b@payout.local', 'authenticated', 'authenticated', '{"full_name":"Payout Owner B"}'),
  ('f0000000-0000-4000-a000-000000000004', 'hiker@payout.local',   'authenticated', 'authenticated', '{"full_name":"Payout Hiker"}'),
  ('f0000000-0000-4000-a000-000000000005', 'admin@payout.local',   'authenticated', 'authenticated', '{"full_name":"Payout Admin"}');
update public.profiles set is_admin = true where id = 'f0000000-0000-4000-a000-000000000005';

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('f1000000-0000-4000-a000-000000000001', 'Payout Operator A', 'payout-operator-a', 'verified', 'f0000000-0000-4000-a000-000000000001'),
  ('f1000000-0000-4000-a000-000000000002', 'Payout Operator B', 'payout-operator-b', 'verified', 'f0000000-0000-4000-a000-000000000003');
insert into public.operator_members (operator_id, user_id, role)
values ('f1000000-0000-4000-a000-000000000001', 'f0000000-0000-4000-a000-000000000002', 'staff');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('f2000000-0000-4000-a000-000000000001', 'payout-trail', 'Payout Trail', 'Mt. Payout', 'CAR', 'Benguet', 2000, 3, true);

-- E1 sells · E2 sells nothing · E3 sells after the rate changes
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('f3000000-0000-4000-a000-000000000001', 'f2000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000001',
   'Payout Trip', public.manila_today() + 10, public.manila_today() + 11, 10, 2500, 'published'),
  ('f3000000-0000-4000-a000-000000000002', 'f2000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000001',
   'Payout Empty Trip', public.manila_today() + 12, public.manila_today() + 13, 10, 2500, 'published'),
  ('f3000000-0000-4000-a000-000000000003', 'f2000000-0000-4000-a000-000000000001', 'f1000000-0000-4000-a000-000000000001',
   'Payout Later Trip', public.manila_today() + 14, public.manila_today() + 15, 10, 2000, 'published');

select set_config('test.one', '[{"full_name":"Payout Hiker","birthdate":"1990-10-10","emergency_contact_name":"Kin","emergency_contact_phone":"09170000041","is_booker":true}]', true);
select set_config('test.two', '[{"full_name":"Payout Hiker","birthdate":"1990-10-10","emergency_contact_name":"Kin","emergency_contact_phone":"09170000041","is_booker":true},{"full_name":"Payout Friend","birthdate":"1991-11-11","emergency_contact_name":"Kin","emergency_contact_phone":"09170000042"}]', true);

-- On E1 the hiker pays for two, and pays for one more then cancels it. On E2 they only
-- hold a seat. On E3 they pay for one.
set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select public.mock_pay((select id from public.hold_seats('f3000000-0000-4000-a000-000000000001', current_setting('test.two')::jsonb, true)));
select set_config('test.gone', (select id::text from public.hold_seats('f3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.gone')::uuid);
select public.cancel_booking(current_setting('test.gone')::uuid, 'Changed plans');
select public.hold_seats('f3000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true);
select public.mock_pay((select id from public.hold_seats('f3000000-0000-4000-a000-000000000003', current_setting('test.one')::jsonb, true)));
reset role;

-- E1 and E2 happen; the daily job closes them.
update public.expeditions set start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id in ('f3000000-0000-4000-a000-000000000001', 'f3000000-0000-4000-a000-000000000002');
select public.complete_finished_expeditions();

-- ── The commission rate ─────────────────────────────────────────────────────

select is(
  (select commission_rate::text from public.operator_terms where operator_id = 'f1000000-0000-4000-a000-000000000001'),
  '0.1000', 'a new operator starts on the standard 10% rate'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.operator_terms), 1, 'owner: reads their own rate only');
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.operator_terms), 0, 'staff: cannot read the rate');
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$select public.set_operator_commission('f1000000-0000-4000-a000-000000000001', 0.01)$$,
  '42501', null, 'owner: cannot change their own rate'
);
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  $$select public.set_operator_commission('f1000000-0000-4000-a000-000000000001', 0.6)$$,
  '22023', null, 'admin: the rate stays between 0 and 50%'
);

-- ── A payout per finished trip ──────────────────────────────────────────────

reset role;
select is(
  (select concat_ws(' | ', hikers, gross_php, commission_rate, commission_php, net_php, status)
     from public.payouts where expedition_id = 'f3000000-0000-4000-a000-000000000001'),
  '2 | 5000.00 | 0.1000 | 500.00 | 4500.00 | pending',
  'a finished trip gets a payout: what its paid hikers paid, less the commission'
);
select is((select count(*)::int from public.payouts where expedition_id = 'f3000000-0000-4000-a000-000000000002'), 0,
  'a trip nobody paid for gets no payout');
select set_config('test.payout', (select id::text from public.payouts where expedition_id = 'f3000000-0000-4000-a000-000000000001'), true);

-- ── Who sees payouts ────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.payouts where operator_id = 'f1000000-0000-4000-a000-000000000001'), 1,
  'owner: sees their payouts');
select throws_ok(
  format('update public.payouts set net_php = 5000 where id = %L', current_setting('test.payout')),
  '42501', null, 'owner: cannot change a payout'
);
select throws_ok(
  format('select public.mark_payout_paid(%L::uuid, %L)', current_setting('test.payout'), 'SELF-PAID'),
  '42501', null, 'owner: cannot mark their own payout paid'
);
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.payouts), 0, 'staff: cannot see payouts');
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.payouts where operator_id = 'f1000000-0000-4000-a000-000000000001'), 0,
  'another operator''s owner: cannot see them');
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.payouts), 0, 'hiker: cannot see payouts');

-- ── Paying out ──────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  format('select public.mark_payout_paid(%L::uuid, %L)', current_setting('test.payout'), '   '),
  '22023', null, 'admin: needs the transfer reference'
);
select is(
  (select status::text || ' ' || paid_reference
     from public.mark_payout_paid(current_setting('test.payout')::uuid, '  GCASH-2026-0001 ')),
  'paid GCASH-2026-0001', 'admin: marks the payout sent, with its reference'
);
select throws_ok(
  format('select public.mark_payout_paid(%L::uuid, %L)', current_setting('test.payout'), 'AGAIN'),
  '22023', null, 'a payout is sent once'
);
select is(
  (select detail ->> 'reference' from public.audit_log
    where action = 'payout.paid' and subject_id = current_setting('test.payout')::uuid),
  'GCASH-2026-0001', 'the payment is logged'
);

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is(
  (select title from public.notifications where kind = 'payout_paid'),
  'Payout sent: ₱4,500', 'the owner hears about it'
);
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.notifications where kind = 'payout_paid'), 0,
  'staff aren''t told about money');

-- ── A new rate applies to trips that end after it ───────────────────────────

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select is(
  (select commission_rate::text from public.set_operator_commission('f1000000-0000-4000-a000-000000000001', 0.15)),
  '0.1500', 'admin: sets the operator''s rate'
);
select is(
  (select concat_ws(' > ', detail ->> 'from', detail ->> 'to') from public.audit_log
    where action = 'operator.commission' and subject_id = 'f1000000-0000-4000-a000-000000000001'),
  '0.1000 > 0.1500', 'the change is logged'
);

reset role;
update public.expeditions set start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id = 'f3000000-0000-4000-a000-000000000003';
select public.complete_finished_expeditions();
select is(
  (select concat_ws(' | ', commission_rate, commission_php, net_php)
     from public.payouts where expedition_id = 'f3000000-0000-4000-a000-000000000003'),
  '0.1500 | 300.00 | 1700.00', 'a trip that ends after the change uses the new rate'
);
select is(
  (select commission_rate::text from public.payouts where expedition_id = 'f3000000-0000-4000-a000-000000000001'),
  '0.1000', 'an earlier payout keeps its rate'
);

-- ── Function privileges ─────────────────────────────────────────────────────

select ok(
  not has_function_privilege('anon', 'public.mark_payout_paid(uuid, text)', 'execute')
  and not has_function_privilege('authenticated', 'public._create_payout(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.handle_trip_completed()', 'execute'),
  'nobody outside calls the payout internals'
);

select * from finish();
rollback;
