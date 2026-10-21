-- Reviews: who can write one and when, what everyone can read, operator replies, and
-- admin moderation.

begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- 50…01 owner · 50…02 staff · 50…03 reviewer · 50…04 another hiker · 50…05 admin

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('50000000-0000-4000-a000-000000000001', 'owner@review.local', 'authenticated', 'authenticated', '{"full_name":"Review Owner"}'),
  ('50000000-0000-4000-a000-000000000002', 'staff@review.local', 'authenticated', 'authenticated', '{"full_name":"Review Staff"}'),
  ('50000000-0000-4000-a000-000000000003', 'bea@review.local',   'authenticated', 'authenticated', '{"full_name":"Bea Marie Ramirez"}'),
  ('50000000-0000-4000-a000-000000000004', 'other@review.local', 'authenticated', 'authenticated', '{"full_name":"Other Hiker"}'),
  ('50000000-0000-4000-a000-000000000005', 'admin@review.local', 'authenticated', 'authenticated', '{"full_name":"Review Admin"}');
update public.profiles set is_admin = true where id = '50000000-0000-4000-a000-000000000005';

insert into public.operators (id, name, slug, verification_status, created_by)
values ('51000000-0000-4000-a000-000000000001', 'Review Operator', 'review-operator', 'verified',
        '50000000-0000-4000-a000-000000000001');
insert into public.operator_members (operator_id, user_id, role)
values ('51000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000002', 'staff');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('52000000-0000-4000-a000-000000000001', 'review-trail', 'Review Trail', 'Mt. Review', 'CAR', 'Benguet', 2000, 3, true);
-- D gets done · A is still ahead
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('53000000-0000-4000-a000-000000000001', '52000000-0000-4000-a000-000000000001', '51000000-0000-4000-a000-000000000001',
   'Review Done Trip', public.manila_today() + 10, public.manila_today() + 11, 10, 2000, 'published'),
  ('53000000-0000-4000-a000-000000000002', '52000000-0000-4000-a000-000000000001', '51000000-0000-4000-a000-000000000001',
   'Review Ahead Trip', public.manila_today() + 20, public.manila_today() + 21, 10, 2000, 'published');

select set_config('test.one', '[{"full_name":"Bea Marie Ramirez","birthdate":"1997-07-07","emergency_contact_name":"Kin","emergency_contact_phone":"09170000004","is_booker":true}]', true);

set local role authenticated;
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000003","role":"authenticated"}';
select set_config('test.done', (select id::text from public.hold_seats('53000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.done')::uuid);
select set_config('test.ahead', (select id::text from public.hold_seats('53000000-0000-4000-a000-000000000002', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.ahead')::uuid);
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000004","role":"authenticated"}';
select set_config('test.others', (select id::text from public.hold_seats('53000000-0000-4000-a000-000000000001', current_setting('test.one')::jsonb, true)), true);
select public.mock_pay(current_setting('test.others')::uuid);
reset role;

-- D happened.
update public.expeditions set start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id = '53000000-0000-4000-a000-000000000001';
select public.complete_finished_expeditions();

-- ── Writing a review ────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000003","role":"authenticated"}';
select throws_ok(
  format('select public.submit_review(%L::uuid, 5, %L)', current_setting('test.ahead'), 'Too soon'),
  '22023', null, 'a trip that hasn''t happened can''t be reviewed'
);
select throws_ok(
  format('select public.submit_review(%L::uuid, 5, %L)', current_setting('test.others'), 'Not mine'),
  'P0002', null, 'someone else''s booking can''t be reviewed'
);
select throws_ok(
  format('select public.submit_review(%L::uuid, 6, null)', current_setting('test.done')),
  '22023', null, 'ratings run from 1 to 5'
);
select throws_ok(
  $$insert into public.reviews (booking_id, expedition_id, trail_id, operator_id, author_id, author_name, rating)
    values (gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), auth.uid(), 'Me', 5)$$,
  '42501', null, 'nobody writes reviews directly'
);
select lives_ok(
  format('select public.submit_review(%L::uuid, 4, %L)', current_setting('test.done'), '  Great guides, cold summit.  '),
  'the booker reviews a completed trip'
);
select is(
  (select author_name || ' · ' || rating || ' · ' || body from public.reviews where booking_id = current_setting('test.done')::uuid),
  'Bea R. · 4 · Great guides, cold summit.', 'it shows a first name and last initial, never the full name'
);
select is(
  (select trail_id::text || ' ' || operator_id::text from public.reviews where booking_id = current_setting('test.done')::uuid),
  '52000000-0000-4000-a000-000000000001 51000000-0000-4000-a000-000000000001',
  'and belongs to the trip''s trail and operator'
);
select lives_ok(
  format('select public.submit_review(%L::uuid, 5, %L)', current_setting('test.done'), 'Even better on reflection.'),
  'the booker edits their review'
);
select is(
  (select count(*)::int || ' · ' || max(rating) from public.reviews where booking_id = current_setting('test.done')::uuid),
  '1 · 5', 'one review per booking, now with the new rating'
);
reset role;
select set_config('test.review', (select id::text from public.reviews where booking_id = current_setting('test.done')::uuid), true);

select is(
  (select count(*)::int from public.notifications where kind = 'review_posted'
    and user_id in ('50000000-0000-4000-a000-000000000001', '50000000-0000-4000-a000-000000000002')),
  2, 'a new review tells the operator''s team, and an edit doesn''t tell them again'
);

-- ── Reading ─────────────────────────────────────────────────────────────────

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.reviews where trail_id = '52000000-0000-4000-a000-000000000001'), 1,
  'anyone can read reviews');
reset role;

-- ── Replies ─────────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  format('select public.reply_to_review(%L::uuid, %L)', current_setting('test.review'), 'Thanks!'),
  'P0002', null, 'someone outside the operator can''t reply'
);
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000002","role":"authenticated"}';
select lives_ok(
  format('select public.reply_to_review(%L::uuid, %L)', current_setting('test.review'), 'Salamat, Bea! See you on the next climb.'),
  'staff reply to a review'
);
reset role;
select is(
  (select title from public.notifications
    where user_id = '50000000-0000-4000-a000-000000000003' and kind = 'review_replied'),
  'The operator replied to your review', 'the reviewer hears about the reply'
);

-- ── Moderation ──────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  format('select public.moderate_review(%L::uuid, true, %L)', current_setting('test.review'), 'I disagree'),
  '42501', null, 'operators can''t hide reviews'
);
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  format('select public.moderate_review(%L::uuid, true, %L)', current_setting('test.review'), '  '),
  '22023', null, 'hiding needs a reason'
);
select lives_ok(
  format('select public.moderate_review(%L::uuid, true, %L)', current_setting('test.review'), 'Contains a phone number'),
  'admin: hides a review'
);
reset role;
select is(
  (select count(*)::int from public.audit_log
    where subject_id = current_setting('test.review')::uuid and action = 'review.hidden'),
  1, 'hiding is logged'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.reviews where trail_id = '52000000-0000-4000-a000-000000000001'), 0,
  'a hidden review disappears for the public');
reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.reviews where id = current_setting('test.review')::uuid), 1,
  'its author still sees it');
set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.reviews where id = current_setting('test.review')::uuid), 1,
  'so does the operator');

set local request.jwt.claims to '{"sub":"50000000-0000-4000-a000-000000000005","role":"authenticated"}';
select lives_ok(
  format('select public.moderate_review(%L::uuid, false)', current_setting('test.review')),
  'admin: shows it again'
);
reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.reviews where trail_id = '52000000-0000-4000-a000-000000000001'), 1,
  'and the public sees it again');
reset role;

select is(
  public.review_author_name('Cher') || ' · ' || public.review_author_name('  ') || ' · ' || public.review_author_name('juan  dela cruz'),
  'Cher · A hiker · juan C.', 'one-word names stay whole, and blank ones read "A hiker"'
);

select * from finish();
rollback;
