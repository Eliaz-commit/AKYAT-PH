-- Booking and permit lifecycles: pay, expire, cancel, refund, reject, check in.

begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

-- ── Fixtures ────────────────────────────────────────────────────────────────

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('e0000000-0000-4000-a000-000000000001', 'owner@flow.local',  'authenticated', 'authenticated', '{"full_name":"Flow Owner"}'),
  ('e0000000-0000-4000-a000-000000000002', 'hiker1@flow.local', 'authenticated', 'authenticated', '{"full_name":"Flow Hiker 1"}'),
  ('e0000000-0000-4000-a000-000000000003', 'hiker2@flow.local', 'authenticated', 'authenticated', '{"full_name":"Flow Hiker 2"}');

insert into public.operators (id, name, slug, verification_status, created_by)
values ('e1000000-0000-4000-a000-000000000001', 'Flow Operator', 'flow-operator', 'verified',
        'e0000000-0000-4000-a000-000000000001');
insert into public.guides (id, operator_id, full_name)
values ('e4000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001', 'Flow Guide');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('e2000000-0000-4000-a000-000000000001', 'flow-trail', 'Flow Trail', 'Mt. Flow', 'CAR', 'Benguet', 2000, 3, true);

-- X: trip for pay/expire/cancel · Y: trip whose permit gets rejected · Z: trip that runs tomorrow
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('e3000000-0000-4000-a000-000000000001', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Trip X', public.manila_today() + 10, public.manila_today() + 11, 10, 2500, 'published'),
  ('e3000000-0000-4000-a000-000000000002', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Trip Y', public.manila_today() + 10, public.manila_today() + 11, 10, 2500, 'published'),
  ('e3000000-0000-4000-a000-000000000003', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Trip Z', public.manila_today() + 1, public.manila_today() + 2, 10, 2500, 'published');

-- Party helper JSON
select set_config('test.one', '[{"full_name":"Flow Hiker","birthdate":"1995-05-05","emergency_contact_name":"Kin","emergency_contact_phone":"09170000009","is_booker":true}]', true);

-- ── Hold, pay, and permit flow as hiker 1 ───────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';

select set_config('test.b1', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'held', 'new booking is held');
select is((select total_php from public.bookings where id = current_setting('test.b1')::uuid), 2500.00, 'total = price x seats');
select ok((select hold_expires_at > now() + interval '14 minutes' from public.bookings where id = current_setting('test.b1')::uuid), 'hold lasts about 15 minutes');
select throws_ok(
  $$select public.hold_seats('e3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, false)$$,
  '22023', null, 'booking without consent is refused'
);

select lives_ok(format('select public.mock_pay(%L::uuid)', current_setting('test.b1')), 'mock payment succeeds');
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'confirmed', 'paid booking is confirmed');
select is((select count(*)::int from public.payments where booking_id = current_setting('test.b1')::uuid and status = 'succeeded'), 1, 'one succeeded payment recorded');
select throws_ok(format('select public.mock_pay(%L::uuid)', current_setting('test.b1')), '22023', null, 'a confirmed booking cannot be paid again');

-- Medical certificate path must be inside the participant's folder.
select set_config('test.p1', (select id::text from public.participants where booking_id = current_setting('test.b1')::uuid), true);
select throws_ok(
  format('select public.submit_medical_clearance(%L::uuid, %L)', current_setting('test.p1'), 'somewhere/else.pdf'),
  '22023', null, 'medical file outside the participant folder is refused'
);
select lives_ok(
  format('select public.submit_medical_clearance(%L::uuid, %L)', current_setting('test.p1'),
         current_setting('test.b1') || '/' || current_setting('test.p1') || '/cert.pdf'),
  'medical file in the participant folder is accepted'
);

-- ── Hold expiry (run as the cron job would) ─────────────────────────────────

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select set_config('test.b2', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);

reset role;
update public.bookings set hold_expires_at = now() - interval '1 minute' where id = current_setting('test.b2')::uuid;
-- >= 1 rather than = 1: a seed hold may also have lapsed by the time tests run.
select ok(public.expire_holds() >= 1, 'expire_holds expires lapsed holds');
select is((select status::text from public.bookings where id = current_setting('test.b2')::uuid), 'expired', 'lapsed hold is expired');
select is((select seats_taken from public.expeditions where id = 'e3000000-0000-4000-a000-000000000001'), 1, 'its seat is released');

-- ── Cancel and refund (mock) ────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select lives_ok(format('select public.cancel_booking(%L::uuid, %L)', current_setting('test.b1'), 'Change of plans'), 'hiker cancels a confirmed booking');
select is((select status::text from public.bookings where id = current_setting('test.b1')::uuid), 'refunded', 'mock refund settles at once');
select is((select seats_taken from public.expeditions where id = 'e3000000-0000-4000-a000-000000000001'), 0, 'cancelled seat is released');

-- ── Unpublishing and permit rejection ───────────────────────────────────────

select set_config('test.b3', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b3')::uuid);

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$update public.expeditions set status = 'draft' where id = 'e3000000-0000-4000-a000-000000000002'$$,
  '23514', null, 'a trip with bookings cannot be unpublished'
);
select lives_ok(
  $$select public.advance_permit('e3000000-0000-4000-a000-000000000002', 'rejected', null, null, 'PAMB quota full')$$,
  'operator rejects the permit with a reason'
);
select is((select status::text from public.expeditions where id = 'e3000000-0000-4000-a000-000000000002'), 'cancelled', 'rejected permit cancels the trip');
select is((select status::text from public.bookings where id = current_setting('test.b3')::uuid), 'refunded', 'and refunds its bookings');

-- ── Check-in needs a cleared permit ─────────────────────────────────────────

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select set_config('test.b4', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000003', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b4')::uuid);

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(format('select public.check_in_booking(%L::uuid)', current_setting('test.b4')), '22023', null, 'check-in refused before the permit clears');

select public.advance_permit('e3000000-0000-4000-a000-000000000003', 'pamb_pending', 'LGU-9');
select public.advance_permit('e3000000-0000-4000-a000-000000000003', 'guide_pending', 'PAMB-9');
select public.advance_permit('e3000000-0000-4000-a000-000000000003', 'cleared', null, 'e4000000-0000-4000-a000-000000000001');
select lives_ok(format('select public.check_in_booking(%L::uuid)', current_setting('test.b4')), 'check-in works once the permit clears');

select * from finish();
rollback;
