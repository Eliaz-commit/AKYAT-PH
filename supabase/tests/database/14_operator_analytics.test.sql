-- Operator analytics: per-trip sales, turnout, and ratings, for the operator's own team only.

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- e0…01 owner of A · e0…02 staff of A · e0…03 owner of B · e0…04 hiker 1 · e0…05 hiker 2
-- e0…06 admin

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('e0000000-0000-4000-a000-000000000001', 'owner-a@stats.local', 'authenticated', 'authenticated', '{"full_name":"Stats Owner A"}'),
  ('e0000000-0000-4000-a000-000000000002', 'staff-a@stats.local', 'authenticated', 'authenticated', '{"full_name":"Stats Staff A"}'),
  ('e0000000-0000-4000-a000-000000000003', 'owner-b@stats.local', 'authenticated', 'authenticated', '{"full_name":"Stats Owner B"}'),
  ('e0000000-0000-4000-a000-000000000004', 'hiker1@stats.local',  'authenticated', 'authenticated', '{"full_name":"Stats Hiker One"}'),
  ('e0000000-0000-4000-a000-000000000005', 'hiker2@stats.local',  'authenticated', 'authenticated', '{"full_name":"Stats Hiker Two"}'),
  ('e0000000-0000-4000-a000-000000000006', 'admin@stats.local',   'authenticated', 'authenticated', '{"full_name":"Stats Admin"}');
update public.profiles set is_admin = true where id = 'e0000000-0000-4000-a000-000000000006';

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('e1000000-0000-4000-a000-000000000001', 'Stats Operator A', 'stats-operator-a', 'verified', 'e0000000-0000-4000-a000-000000000001'),
  ('e1000000-0000-4000-a000-000000000002', 'Stats Operator B', 'stats-operator-b', 'verified', 'e0000000-0000-4000-a000-000000000003');
insert into public.operator_members (operator_id, user_id, role)
values ('e1000000-0000-4000-a000-000000000001', 'e0000000-0000-4000-a000-000000000002', 'staff');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('e2000000-0000-4000-a000-000000000001', 'stats-trail', 'Stats Trail', 'Mt. Stats', 'CAR', 'Benguet', 2000, 3, true);

-- E1 is ahead · E2 gets done · E3 is a draft · E4 is cancelled after going on sale
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('e3000000-0000-4000-a000-000000000001', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Stats Ahead', public.manila_today() + 10, public.manila_today() + 11, 10, 2000, 'published'),
  ('e3000000-0000-4000-a000-000000000002', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Stats Done', public.manila_today() + 12, public.manila_today() + 13, 10, 2000, 'published'),
  ('e3000000-0000-4000-a000-000000000003', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Stats Draft', public.manila_today() + 14, public.manila_today() + 15, 10, 2000, 'draft'),
  ('e3000000-0000-4000-a000-000000000004', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Stats Called Off', public.manila_today() + 20, public.manila_today() + 21, 10, 2000, 'published');

select set_config('test.one', '[{"full_name":"Stats Hiker","birthdate":"1991-01-01","emergency_contact_name":"Kin","emergency_contact_phone":"09170000031","is_booker":true}]', true);
select set_config('test.two', '[{"full_name":"Stats Hiker","birthdate":"1991-01-01","emergency_contact_name":"Kin","emergency_contact_phone":"09170000031","is_booker":true},{"full_name":"Stats Friend","birthdate":"1992-02-02","emergency_contact_name":"Kin","emergency_contact_phone":"09170000032"}]', true);

set local role authenticated;
-- Ahead: hiker 1 pays for two; hiker 2 holds one (it runs out) and pays one then cancels.
-- Done: both hikers pay for one each.
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select public.mock_pay((select id from public.hold_seats('e3000000-0000-4000-a000-000000000001', current_setting('test.two')::jsonb, true)));
select set_config('test.d1', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.d1')::uuid);
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select set_config('test.hold', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select set_config('test.gone', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.gone')::uuid);
select public.cancel_booking(current_setting('test.gone')::uuid, 'Changed plans');
select set_config('test.d2', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.d2')::uuid);
-- The owner calls off the last trip.
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select public.cancel_expedition('e3000000-0000-4000-a000-000000000004', 'Typhoon warning');
reset role;

-- The hold runs out. Done happened: hiker 1 checked in, hiker 2 didn't show.
update public.bookings set status = 'expired', hold_expires_at = null where id = current_setting('test.hold')::uuid;
update public.expeditions set seats_taken = seats_taken - 1 where id = 'e3000000-0000-4000-a000-000000000001';
update public.bookings set checked_in_at = now() where id = current_setting('test.d1')::uuid;
update public.bookings set status = 'completed'
 where id in (current_setting('test.d1')::uuid, current_setting('test.d2')::uuid);
update public.expeditions set status = 'completed', start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id = 'e3000000-0000-4000-a000-000000000002';

-- Both review Done; an admin hides hiker 2's review.
set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select public.submit_review(current_setting('test.d1')::uuid, 5, 'Great');
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select set_config('test.r2', (select id::text from public.submit_review(current_setting('test.d2')::uuid, 2, 'Rude words')), true);
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000006","role":"authenticated"}';
select public.moderate_review(current_setting('test.r2')::uuid, true, 'Abusive');
reset role;

-- ── Who may read them ───────────────────────────────────────────────────────

select ok(not has_function_privilege('anon', 'public.operator_trip_stats(uuid, date, date)', 'execute'),
  'anon: cannot read operator analytics');

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is(
  (select string_agg(title, ', ' order by title) from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001')),
  'Stats Ahead, Stats Called Off, Stats Done', 'staff: see every trip that went on sale, not drafts'
);

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is_empty($$select * from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001')$$,
  'another operator''s owner: sees nothing');

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select is_empty($$select * from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001')$$,
  'hiker: sees nothing');

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000006","role":"authenticated"}';
select is((select count(*)::int from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001')), 3,
  'admin: sees the operator''s trips');

-- ── What they count ─────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is(
  (select concat_ws(' | ', paid_bookings, paid_seats, gross_php, cancelled_bookings, refunded_php, expired_holds)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001') where title = 'Stats Ahead'),
  '1 | 2 | 4000.00 | 1 | 2000.00 | 1',
  'a trip ahead: paid bookings and seats, value, cancellations, refunds, and lapsed holds'
);
select is(
  (select concat_ws(' | ', status, paid_seats, checked_in_seats, gross_php)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001') where title = 'Stats Done'),
  'completed | 2 | 1 | 4000.00', 'a finished trip: who paid and who showed up'
);
select is(
  (select concat_ws(' | ', review_count, avg_rating)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001') where title = 'Stats Done'),
  '1 | 5.00', 'hidden reviews don''t count toward the rating'
);
select is(
  (select concat_ws(' | ', status, paid_seats, review_count, coalesce(avg_rating::text, 'none'))
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001') where title = 'Stats Called Off'),
  'cancelled | 0 | 0 | none', 'a called-off trip shows with nothing sold'
);

-- Ahead: 3 holds settled (1 paid, 1 lapsed, 1 paid then cancelled). Its paid booking has 2
-- participants, so 6 requirement items; staff verify one.
reset role;
update public.clearances set status = 'verified'
 where id = (select c.id from public.clearances c
               join public.participants p on p.id = c.participant_id
               join public.bookings b on b.id = p.booking_id
              where b.expedition_id = 'e3000000-0000-4000-a000-000000000001'
                and b.status = 'confirmed' and c.kind = 'orientation'
              limit 1);
set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is(
  (select concat_ws(' | ', resolved_holds, expired_holds, paid_ever, cancelled_after_paying)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001') where title = 'Stats Ahead'),
  '3 | 1 | 2 | 1', 'hold expiry and cancellation counts: a lapsed hold is not a cancellation'
);
select is(
  (select concat_ws(' | ', requirements_total, requirements_verified)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001') where title = 'Stats Ahead'),
  '6 | 1', 'requirement items count only participants on paid bookings'
);

-- ── Date range ──────────────────────────────────────────────────────────────

select is(
  (select string_agg(title, ', ' order by title)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001', public.manila_today(), null)),
  'Stats Ahead, Stats Called Off', 'from today: only trips ahead'
);
select is(
  (select string_agg(title, ', ' order by title)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001', null, public.manila_today())),
  'Stats Done', 'up to today: only trips that started'
);
select is(
  (select string_agg(title, ', ' order by title)
     from public.operator_trip_stats('e1000000-0000-4000-a000-000000000001',
                                     public.manila_today() + 10, public.manila_today() + 10)),
  'Stats Ahead', 'both ends of the range count'
);

select * from finish();
rollback;
