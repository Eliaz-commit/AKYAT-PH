-- PayMongo: who can start a checkout, webhook payments, and refunds owed, sent, and settled.

begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- ── Fixtures ────────────────────────────────────────────────────────────────

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('a2300000-0000-4000-a000-000000000001', 'owner@paymongo.local',  'authenticated', 'authenticated', '{"full_name":"Pay Owner"}'),
  ('a2300000-0000-4000-a000-000000000002', 'hiker1@paymongo.local', 'authenticated', 'authenticated', '{"full_name":"Pay Hiker 1"}'),
  ('a2300000-0000-4000-a000-000000000003', 'hiker2@paymongo.local', 'authenticated', 'authenticated', '{"full_name":"Pay Hiker 2"}'),
  ('a2300000-0000-4000-a000-000000000004', 'admin@paymongo.local',  'authenticated', 'authenticated', '{"full_name":"Pay Admin"}');
update public.profiles set is_admin = true where id = 'a2300000-0000-4000-a000-000000000004';

insert into public.operators (id, name, slug, verification_status, created_by)
values ('a2310000-0000-4000-a000-000000000001', 'Pay Operator', 'pay-operator', 'verified',
        'a2300000-0000-4000-a000-000000000001');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('a2320000-0000-4000-a000-000000000001', 'pay-trail', 'Pay Trail', 'Mt. Pay', 'CAR', 'Benguet', 2000, 3, true);
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status)
values ('a2330000-0000-4000-a000-000000000001', 'a2320000-0000-4000-a000-000000000001',
        'a2310000-0000-4000-a000-000000000001', 'Pay Trip',
        public.manila_today() + 10, public.manila_today() + 11, 10, 2500, 'published');

select set_config('test.one', '[{"full_name":"Pay Hiker","birthdate":"1995-05-05","emergency_contact_name":"Kin","emergency_contact_phone":"09170000009","is_booker":true}]', true);

-- Payments go live for this test; the rollback puts them back.
update public.app_config set payments_mode = 'live';

-- ── Who can start a checkout ────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"a2300000-0000-4000-a000-000000000002","role":"authenticated"}';
select set_config('test.b1', (select id::text from public.hold_seats('a2330000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);

select is((select amount_php from public.payable_booking(current_setting('test.b1')::uuid)), 2500.00,
  'the hiker can pay their held booking through PayMongo');
select throws_ok(format('select public.mock_pay(%L::uuid)', current_setting('test.b1')),
  '42501', null, 'test payments stop once payments are live');

set local request.jwt.claims to '{"sub":"a2300000-0000-4000-a000-000000000003","role":"authenticated"}';
select throws_ok(format('select * from public.payable_booking(%L::uuid)', current_setting('test.b1')),
  'P0002', null, 'another hiker cannot pay it');
select set_config('test.b2', (select id::text from public.hold_seats('a2330000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select set_config('test.b3', (select id::text from public.hold_seats('a2330000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select throws_ok(format('select public.record_paymongo_payment(%L::uuid, %L, 2500)', current_setting('test.b2'), 'pay_t0'),
  '42501', null, 'hikers cannot record payments');
select throws_ok('select * from public.claim_paymongo_refunds()',
  '42501', null, 'hikers cannot take refunds to send');
select ok(not has_function_privilege('authenticated', 'public.record_paymongo_refund(text, text, text, text)', 'execute'),
  'hikers cannot settle refunds');

reset role;
update public.bookings set hold_expires_at = now() - interval '1 minute' where id = current_setting('test.b2')::uuid;
set local role authenticated;
select throws_ok(format('select * from public.payable_booking(%L::uuid)', current_setting('test.b2')),
  '22023', null, 'a lapsed hold cannot start a checkout');

-- ── Payments from the webhook ───────────────────────────────────────────────

set local role service_role;
select is(public.record_paymongo_payment(current_setting('test.b1')::uuid, 'pay_t1', 2500), 'confirmed',
  'a PayMongo payment confirms the booking');
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'confirmed',
  'the booking is confirmed');
select is(public.record_paymongo_payment(current_setting('test.b1')::uuid, 'pay_t1', 2500), 'confirmed',
  'the same webhook twice changes nothing');
select is((select count(*)::int from public.payments where booking_id = current_setting('test.b1')::uuid), 1,
  'one payment is recorded');

select is(public.record_paymongo_payment(current_setting('test.b1')::uuid, 'pay_t2', 2500), 'not_payable',
  'a second payment for a paid booking is refused');
select ok((select refund_due_at is not null and status = 'succeeded' from public.payments where provider_ref = 'pay_t2'),
  'and kept to be refunded');
select is((select count(*)::int from public.notifications
            where user_id = 'a2300000-0000-4000-a000-000000000002' and kind = 'payment_refunded'), 1,
  'the hiker hears it will be refunded');

select is(public.record_paymongo_payment(current_setting('test.b2')::uuid, 'pay_t3', 100), 'amount_mismatch',
  'a payment of the wrong amount is refused');
select is((select status::text from public.bookings where id = current_setting('test.b2')::uuid), 'held',
  'and leaves the booking as it was');
select is(public.record_paymongo_payment('a2399999-0000-4000-a000-000000000000', 'pay_t4', 100), 'booking_not_found',
  'a payment for no booking is ignored');

-- ── Refunds ─────────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"a2300000-0000-4000-a000-000000000002","role":"authenticated"}';
select lives_ok(format('select public.cancel_booking(%L::uuid)', current_setting('test.b1')),
  'the hiker cancels the paid booking');
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'cancelled',
  'it waits for the refund');

set local role service_role;
select set_eq($$select payment_ref from public.claim_paymongo_refunds() where payment_ref like 'pay_t%'$$,
  array['pay_t1', 'pay_t2', 'pay_t3'], 'paymongo-refunds takes every refund owed');
select is_empty($$select 1 from public.claim_paymongo_refunds() where payment_ref like 'pay_t%'$$,
  'and not again while it sends them');

select lives_ok($$select public.record_paymongo_refund('pay_t1', 'pending', 'ref_t1')$$,
  'a sent refund is recorded');
select lives_ok($$select public.record_paymongo_refund('pay_t1', 'succeeded', 'ref_t1')$$,
  'PayMongo''s webhook settles it');
select is((select status::text || ' ' || refund_ref from public.payments where provider_ref = 'pay_t1'), 'refunded ref_t1',
  'the payment is refunded');
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'refunded',
  'and so is the booking');

select lives_ok($$select public.record_paymongo_refund('pay_t2', 'failed', null, 'payment_not_refundable')$$,
  'a refund PayMongo refuses is recorded');
select is((select count(*)::int from public.notifications
            where user_id = 'a2300000-0000-4000-a000-000000000004' and kind = 'refund_failed'), 1,
  'admins hear about it');

reset role;
update public.payments set refund_attempted_at = now() - interval '11 minutes' where provider_ref in ('pay_t2', 'pay_t3');
set local role service_role;
select set_eq($$select payment_ref from public.claim_paymongo_refunds() where payment_ref like 'pay_t%'$$,
  array['pay_t3'], 'a refused refund is not tried again; an unanswered one is');

-- A test payment still refunds at once after payments go live.
reset role;
insert into public.payments (booking_id, provider, provider_ref, amount_php, status, paid_at)
values (current_setting('test.b3')::uuid, 'mock', 'mock_t5', 2500, 'succeeded', now());
update public.bookings set status = 'confirmed', hold_expires_at = null where id = current_setting('test.b3')::uuid;
select is((select status::text from public._cancel_booking(current_setting('test.b3')::uuid, 'Test')), 'refunded',
  'cancelling a test payment refunds it at once, whatever payments_mode says');

select * from finish();
rollback;
