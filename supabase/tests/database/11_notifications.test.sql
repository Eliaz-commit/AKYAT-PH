-- Notifications: who hears about what, nobody hears about their own clicks (except
-- receipts), everyone reads only their own, and the email queue.

begin;
create extension if not exists pgtap with schema extensions;
select plan(29);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- 60…01 owner · 60…02 staff · 60…03 hiker 1 · 60…04 hiker 2 (email off) · 60…05 admin
-- 60…06 invitee · 60…07 someone registering a new operator

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('60000000-0000-4000-a000-000000000001', 'owner@notify.local',     'authenticated', 'authenticated', '{"full_name":"Notify Owner"}'),
  ('60000000-0000-4000-a000-000000000002', 'staff@notify.local',     'authenticated', 'authenticated', '{"full_name":"Notify Staff"}'),
  ('60000000-0000-4000-a000-000000000003', 'hiker1@notify.local',    'authenticated', 'authenticated', '{"full_name":"Notify Hiker One"}'),
  ('60000000-0000-4000-a000-000000000004', 'hiker2@notify.local',    'authenticated', 'authenticated', '{"full_name":"Notify Hiker Two"}'),
  ('60000000-0000-4000-a000-000000000005', 'admin@notify.local',     'authenticated', 'authenticated', '{"full_name":"Notify Admin"}'),
  ('60000000-0000-4000-a000-000000000006', 'newcomer@notify.local',  'authenticated', 'authenticated', '{"full_name":"Nina Newcomer"}'),
  ('60000000-0000-4000-a000-000000000007', 'registrant@notify.local','authenticated', 'authenticated', '{"full_name":"Notify Registrant"}');
update public.profiles set is_admin = true where id = '60000000-0000-4000-a000-000000000005';
update public.profiles set email_notifications = false where id = '60000000-0000-4000-a000-000000000004';

insert into public.operators (id, name, slug, verification_status, created_by)
values ('61000000-0000-4000-a000-000000000001', 'Notify Operator', 'notify-operator', 'verified',
        '60000000-0000-4000-a000-000000000001');
insert into public.operator_members (operator_id, user_id, role)
values ('61000000-0000-4000-a000-000000000001', '60000000-0000-4000-a000-000000000002', 'staff');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('62000000-0000-4000-a000-000000000001', 'notify-trail', 'Notify Trail', 'Mt. Notify', 'CAR', 'Benguet', 2000, 3, true);
-- E gets cancelled by its owner · E2 is completed
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('63000000-0000-4000-a000-000000000001', '62000000-0000-4000-a000-000000000001', '61000000-0000-4000-a000-000000000001',
   'Notify Trip', public.manila_today() + 10, public.manila_today() + 11, 10, 2000, 'published'),
  ('63000000-0000-4000-a000-000000000002', '62000000-0000-4000-a000-000000000001', '61000000-0000-4000-a000-000000000001',
   'Notify Done Trip', public.manila_today() + 12, public.manila_today() + 13, 10, 2000, 'published');

select set_config('test.one', '[{"full_name":"Paolo Party","birthdate":"1992-02-02","emergency_contact_name":"Kin","emergency_contact_phone":"09170000005","is_booker":true}]', true);

-- Hiker 1 pays for E and E2; hiker 2 pays for E.
set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000003","role":"authenticated"}';
select set_config('test.b1', (select id::text from public.hold_seats('63000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b1')::uuid);
select set_config('test.b3', (select id::text from public.hold_seats('63000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b3')::uuid);
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000004","role":"authenticated"}';
select set_config('test.b2', (select id::text from public.hold_seats('63000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.b2')::uuid);
reset role;

select set_config('test.p1', (select id::text from public.participants where booking_id = current_setting('test.b1')::uuid), true);

-- ── Bookings paid ───────────────────────────────────────────────────────────

select is(
  (select count(*)::int from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000003' and kind = 'booking_confirmed'),
  2, 'the booker gets a confirmation for each paid booking, though they paid it themselves'
);
select is(
  (select count(*)::int from public.notifications
    where user_id in ('60000000-0000-4000-a000-000000000001', '60000000-0000-4000-a000-000000000002')
      and kind = 'booking_paid'),
  6, 'everyone on the operator''s team hears about each paid booking'
);
select is(
  (select email_status from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000003' and kind = 'booking_confirmed' limit 1),
  'pending', 'notifications wait for email by default'
);
select is(
  (select email_status from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000004' and kind = 'booking_confirmed'),
  'skipped', 'no email for someone who turned email off'
);
select ok(
  (select bool_and(link like '/bookings/%') from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000003' and kind = 'booking_confirmed'),
  'the confirmation links to the booking'
);

-- ── Medical certificates ────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000003","role":"authenticated"}';
select public.submit_medical_clearance(current_setting('test.p1')::uuid,
  current_setting('test.b1') || '/' || current_setting('test.p1') || '/cert.pdf');
reset role;
select is(
  (select count(*)::int from public.notifications where kind = 'clearance_submitted'
    and user_id in ('60000000-0000-4000-a000-000000000001', '60000000-0000-4000-a000-000000000002')),
  2, 'an uploaded certificate tells the operator''s team'
);
select is(
  (select count(*)::int from public.notifications where kind = 'clearance_submitted' and body like '%Paolo%'),
  0, 'without naming the hiker'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000002","role":"authenticated"}';
select public.review_clearance(
  (select id from public.clearances where participant_id = current_setting('test.p1')::uuid and kind = 'medical'),
  'verified');
reset role;
select is(
  (select title from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000003' and kind = 'clearance_reviewed'),
  'Paolo Party''s medical certificate is verified', 'the booker hears their certificate was verified'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000002' and kind = 'clearance_reviewed'),
  0, 'the staff member who reviewed it hears nothing'
);

-- ── Permits ─────────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000002","role":"authenticated"}';
select public.advance_permit('63000000-0000-4000-a000-000000000001', 'pamb_pending', 'LGU-1');
reset role;
select is(
  (select count(*)::int from public.notifications where kind = 'permit_updated' and title = 'LGU endorsed your trip'
    and user_id in ('60000000-0000-4000-a000-000000000003', '60000000-0000-4000-a000-000000000004')),
  2, 'each booker on the trip hears the permit moved'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000002' and kind = 'permit_updated'),
  0, 'the staff member who moved it hears nothing'
);

-- ── Cancellations ───────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000004","role":"authenticated"}';
select public.cancel_booking(current_setting('test.b2')::uuid);
reset role;
select is(
  (select count(*)::int from public.notifications where kind = 'booking_cancelled_by_hiker'
    and user_id in ('60000000-0000-4000-a000-000000000001', '60000000-0000-4000-a000-000000000002')),
  2, 'a hiker cancelling tells the operator''s team'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000004' and kind = 'booking_cancelled'),
  0, 'but not the hiker who cancelled'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000001","role":"authenticated"}';
select public.cancel_expedition('63000000-0000-4000-a000-000000000001', 'Typhoon signal no. 2.');
reset role;
select is(
  (select body from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000003' and kind = 'booking_cancelled'),
  'Typhoon signal no. 2. Your payment is refunded in full.',
  'an operator cancelling tells the booker why, and that they''re refunded'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000001' and kind like 'booking_cancelled%'),
  1, 'the owner who cancelled hears nothing new (just the hiker''s earlier cancellation)'
);

-- ── Trips ending ────────────────────────────────────────────────────────────

update public.expeditions set start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id = '63000000-0000-4000-a000-000000000002';
select public.complete_finished_expeditions();
select is(
  (select title from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000003' and kind = 'trip_completed'),
  'How was Notify Trail?', 'a finished trip asks the booker for a review'
);

-- ── Operators ───────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000007","role":"authenticated"}';
insert into public.operators (name, slug) values ('Brand New Climbs', 'brand-new-climbs');
reset role;
select is(
  (select title from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000005' and kind = 'operator_registered'),
  'New operator to verify: Brand New Climbs', 'a registration tells the admins'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000005","role":"authenticated"}';
select public.verify_operator((select id from public.operators where slug = 'brand-new-climbs'), 'verified');
reset role;
select is(
  (select title from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000007' and kind = 'operator_verification'),
  'AkyatPH verified Brand New Climbs', 'verification tells the operator''s owner'
);

-- ── Teams ───────────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000001","role":"authenticated"}';
select set_config('test.invite',
  (select token from public.create_operator_invite('61000000-0000-4000-a000-000000000001', 'newcomer@notify.local')), true);
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000006","role":"authenticated"}';
select public.accept_operator_invite(current_setting('test.invite'));
reset role;
select is(
  (select count(*)::int from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000001' and kind = 'member_joined'
      and title = 'Nina Newcomer joined Notify Operator'),
  1, 'someone joining tells the owners'
);
select is(
  (select count(*)::int from public.notifications where user_id = '60000000-0000-4000-a000-000000000006'),
  0, 'the person who joined hears nothing'
);

-- ── Reading them ────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"60000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is(
  (select count(*)::int from public.notifications where user_id <> '60000000-0000-4000-a000-000000000003'),
  0, 'a user reads only their own notifications'
);
select throws_ok(
  $$insert into public.notifications (user_id, kind, title) values (auth.uid(), 'booking_paid', 'Fake')$$,
  '42501', null, 'nobody writes notifications directly'
);
select throws_ok(
  $$update public.notifications set read_at = now()$$,
  '42501', null, 'nobody updates notifications directly'
);
select set_config('test.unread', (select count(*)::text from public.notifications where read_at is null), true);
select is(public.mark_notifications_read(), current_setting('test.unread')::int,
  'mark_notifications_read marks the caller''s unread ones');
select is((select count(*)::int from public.notifications where read_at is null), 0, 'leaving none unread');
reset role;
select ok(
  (select count(*) > 0 from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000002' and read_at is null),
  'and other people''s untouched'
);

-- ── The email queue ─────────────────────────────────────────────────────────

select ok(
  not has_function_privilege('authenticated', 'public.claim_notification_emails(integer)', 'execute')
  and not has_function_privilege('authenticated', 'public.request_notification_emails()', 'execute')
  and not has_function_privilege('authenticated', 'public.notify(uuid, text, text, text, text, boolean)', 'execute'),
  'only the server can queue and send emails'
);

-- Claim everything waiting (the dev database may have its own), then report hiker 1's as sent.
select set_config('test.claimed', (
  select string_agg(id::text, ',') from public.claim_notification_emails(10000)
   where email = 'hiker1@notify.local'
), true);
select public.finish_notification_emails(string_to_array(current_setting('test.claimed'), ',')::uuid[]);
select is(
  (select count(*)::int from public.notifications
    where user_id = '60000000-0000-4000-a000-000000000003' and email_status = 'sent' and emailed_at is not null),
  (select count(*)::int from public.notifications where user_id = '60000000-0000-4000-a000-000000000003'),
  'claimed emails are reported sent'
);

insert into public.notifications (user_id, kind, title, created_at)
values ('60000000-0000-4000-a000-000000000002', 'booking_paid', 'An old one', now() - interval '2 hours');
select public.request_notification_emails();
select is(
  (select email_status from public.notifications where title = 'An old one'),
  'skipped', 'an email that waited over an hour is dropped'
);

select * from finish();
rollback;
