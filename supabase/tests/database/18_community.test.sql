-- Community: public profiles, follows, blocks, the trail feed (posts, likes, comments,
-- reports), and hiking groups.

begin;
create extension if not exists pgtap with schema extensions;
select plan(70);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- e0…01 Bea (hiker) · e0…02 Carlo (hiker) · e0…03 Dina (hiker) · e0…04 admin · e0…05 operator owner

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('e0000000-0000-4000-a000-000000000001', 'bea@community.local',   'authenticated', 'authenticated', '{"full_name":"Bea Marie Ramirez"}'),
  ('e0000000-0000-4000-a000-000000000002', 'carlo@community.local', 'authenticated', 'authenticated', '{"full_name":"Carlo Santos"}'),
  ('e0000000-0000-4000-a000-000000000003', 'dina@community.local',  'authenticated', 'authenticated', '{"full_name":"Dina Cruz"}'),
  ('e0000000-0000-4000-a000-000000000004', 'admin@community.local', 'authenticated', 'authenticated', '{"full_name":"Comm Admin"}'),
  ('e0000000-0000-4000-a000-000000000005', 'owner@community.local', 'authenticated', 'authenticated', '{"full_name":"Comm Owner"}');
update public.profiles set is_admin = true where id = 'e0000000-0000-4000-a000-000000000004';

insert into public.operators (id, name, slug, verification_status, created_by)
values ('e1000000-0000-4000-a000-000000000001', 'Comm Operator', 'comm-operator', 'verified',
        'e0000000-0000-4000-a000-000000000005');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published) values
  ('e2000000-0000-4000-a000-000000000001', 'comm-trail', 'Comm Trail', 'Mt. Comm', 'CAR', 'Benguet', 2100, 3, true),
  ('e2000000-0000-4000-a000-000000000002', 'comm-draft', 'Comm Draft', 'Mt. Draft', 'CAR', 'Benguet', 1500, 2, false);
-- 01 gets done · 02 is still ahead
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('e3000000-0000-4000-a000-000000000001', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Comm Done Trip', public.manila_today() + 10, public.manila_today() + 11, 10, 2000, 'published'),
  ('e3000000-0000-4000-a000-000000000002', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Comm Ahead Trip', public.manila_today() + 20, public.manila_today() + 21, 10, 2000, 'published');

select set_config('test.party', '[{"full_name":"Bea Marie Ramirez","birthdate":"1997-07-07","emergency_contact_name":"Kin","emergency_contact_phone":"09170000004","is_booker":true}]', true);

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select set_config('test.done', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000001', current_setting('test.party')::jsonb, true)), true);
select public.mock_pay(current_setting('test.done')::uuid);
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select set_config('test.carlo', (select id::text from public.hold_seats('e3000000-0000-4000-a000-000000000002', current_setting('test.party')::jsonb, true)), true);
select public.mock_pay(current_setting('test.carlo')::uuid);
reset role;

update public.expeditions set start_date = public.manila_today() - 3, end_date = public.manila_today() - 2
 where id = 'e3000000-0000-4000-a000-000000000001';
select public.complete_finished_expeditions();

-- ── Function privileges ─────────────────────────────────────────────────────

select ok(not has_function_privilege('anon', 'public.create_group(text, text, text, text)', 'execute'),
  'anon: cannot create a group');
select ok(not has_function_privilege('anon', 'public.report_post(uuid, text)', 'execute'),
  'anon: cannot report a post');
select ok(has_function_privilege('anon', 'public.public_profile(uuid)', 'execute'),
  'anon: can read public profiles');
select ok(not has_function_privilege('authenticated', 'public.notify_in_app(uuid, text, text, text, text)', 'execute'),
  'hikers: cannot write notifications directly');

-- ── Posting ─────────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select lives_ok(
  $$update public.profiles set bio = 'Weekend hiker', show_climbs = false where id = 'e0000000-0000-4000-a000-000000000001'$$,
  'hiker: sets a bio and keeps climbs private'
);
select lives_ok(
  $$insert into public.posts (body, trail_id, photo_paths)
    values ('Sea of clouds today', 'e2000000-0000-4000-a000-000000000001', '{e0000000-0000-4000-a000-000000000001/a.jpg}')$$,
  'hiker: posts a summit log with a photo in their folder'
);
select is(
  (select author_name || ' ' || verified::text || ' ' || like_count::text from public.posts where body = 'Sea of clouds today'),
  'Bea R. false 0',
  'hiker: the post shows a first name and last initial, unverified, no likes'
);
select lives_ok(
  format($$insert into public.posts (body, booking_id) values ('Verified climb', %L)$$, current_setting('test.done')),
  'hiker: posts about their own completed trip'
);
select is(
  (select verified::text || ' ' || trail_id::text from public.posts where body = 'Verified climb'),
  'true e2000000-0000-4000-a000-000000000001',
  'hiker: a post from a completed trip is a verified summit on that trail'
);
select throws_ok(
  format($$insert into public.posts (body, booking_id) values ('Not mine', %L)$$, current_setting('test.carlo')),
  '42501', null, 'hiker: cannot claim someone else''s trip'
);
select throws_ok(
  $$insert into public.posts (body, photo_paths) values ('Sneaky', '{e0000000-0000-4000-a000-000000000002/x.jpg}')$$,
  '42501', null, 'hiker: cannot attach photos from another hiker''s folder'
);
select throws_ok(
  $$insert into public.posts (body, summited_on) values ('Tomorrow', public.manila_today() + 1)$$,
  '42501', null, 'hiker: cannot post a summit in the future'
);
select throws_ok(
  $$insert into public.posts (body, trail_id) values ('Draft', 'e2000000-0000-4000-a000-000000000002')$$,
  '42501', null, 'hiker: cannot post about an unpublished trail'
);
select throws_ok(
  $$insert into public.posts (body, verified) values ('Fake badge', true)$$,
  '42501', null, 'hiker: cannot mark their own post verified'
);
select throws_ok(
  $$update public.posts set like_count = 999$$,
  '42501', null, 'hiker: cannot change counts'
);
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('post-photos', 'e0000000-0000-4000-a000-000000000001/a.jpg')$$,
  'hiker: uploads a post photo into their folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('post-photos', 'e0000000-0000-4000-a000-000000000002/x.jpg')$$,
  '42501', null, 'hiker: cannot upload into another hiker''s folder'
);
select set_config('test.post', (select id::text from public.posts where body = 'Sea of clouds today'), true);

-- ── Anonymous visitor ───────────────────────────────────────────────────────

reset role;
set local role anon;
set local request.jwt.claims to '{"role":"anon"}';

select is((select count(*)::int from public.posts where author_id = 'e0000000-0000-4000-a000-000000000001'), 2,
  'anon: reads the feed');
select throws_ok($$select booking_id from public.posts$$, '42501', null, 'anon: cannot see which booking a post came from');
select throws_ok($$insert into public.posts (body) values ('Anon')$$, '42501', null, 'anon: cannot post');
select throws_ok($$select 1 from public.follows$$, '42501', null, 'anon: cannot read follows');
select is(
  (select public.public_profile('e0000000-0000-4000-a000-000000000001') ->> 'name'),
  'Bea R.',
  'anon: sees a public name only'
);
select ok(
  (select public.public_profile('e0000000-0000-4000-a000-000000000001') -> 'climbs') = 'null'::jsonb,
  'anon: climbs stay private until the hiker shows them'
);

-- ── Likes, comments, follows ────────────────────────────────────────────────

reset role;
set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';

select lives_ok(format($$insert into public.post_likes (post_id) values (%L)$$, current_setting('test.post')),
  'another hiker: likes the post');
select throws_ok(format($$insert into public.post_likes (post_id) values (%L)$$, current_setting('test.post')),
  '23505', null, 'another hiker: cannot like it twice');
select lives_ok(
  format($$insert into public.post_comments (post_id, body) values (%L, 'Ganda!')$$, current_setting('test.post')),
  'another hiker: comments'
);
select is(
  (select like_count::text || ' ' || comment_count::text from public.posts where id = current_setting('test.post')::uuid),
  '1 1',
  'the post counts the like and the comment'
);
select lives_ok($$insert into public.follows (followee_id) values ('e0000000-0000-4000-a000-000000000001')$$,
  'another hiker: follows the author');
select throws_ok($$insert into public.follows (followee_id) values ('e0000000-0000-4000-a000-000000000002')$$,
  '23514', null, 'another hiker: cannot follow themselves');
select is(
  (select (public.public_profile('e0000000-0000-4000-a000-000000000001') ->> 'followers') || ' ' ||
          (public.public_profile('e0000000-0000-4000-a000-000000000001') ->> 'is_following')),
  '1 true',
  'the profile counts the follower'
);
select is((select count(*)::int from public.post_likes), 1, 'another hiker: sees only their own likes');
select is(
  (select count(*)::int from storage.objects where bucket_id = 'post-photos' and name like 'e0000000-0000-4000-a000-000000000001/%'),
  0,
  'another hiker: cannot list the author''s photo folder'
);
delete from public.posts where id = current_setting('test.post')::uuid;

reset role;
select is(
  (select string_agg(kind || ':' || email_status, ',' order by kind) from public.notifications
    where user_id = 'e0000000-0000-4000-a000-000000000001' and kind in ('post_comment', 'new_follower')),
  'new_follower:skipped,post_comment:skipped',
  'the author hears about the comment and the follower, in the app only'
);
select is((select count(*)::int from public.posts where id = current_setting('test.post')::uuid), 1,
  'another hiker''s delete left the post alone');

-- ── The author ──────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';

update public.profiles set show_climbs = true where id = 'e0000000-0000-4000-a000-000000000001';
select is(
  (select jsonb_array_length(public.public_profile('e0000000-0000-4000-a000-000000000001') -> 'climbs')),
  1,
  'author: showing climbs lists their completed trip'
);
delete from public.post_comments where body = 'Ganda!';
select is((select comment_count from public.posts where id = current_setting('test.post')::uuid), 0,
  'author: removes a comment on their post');
select lives_ok($$insert into public.blocks (blocked_id) values ('e0000000-0000-4000-a000-000000000002')$$,
  'author: blocks the other hiker');

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.follows), 0, 'blocking ended the follow');
select throws_ok($$insert into public.follows (followee_id) values ('e0000000-0000-4000-a000-000000000001')$$,
  '42501', null, 'a blocked hiker cannot follow again');
select throws_ok(
  format($$insert into public.post_comments (post_id, body) values (%L, 'Hello?')$$, current_setting('test.post')),
  '42501', null, 'a blocked hiker cannot comment'
);
select is((select count(*)::int from public.blocks), 0, 'a blocked hiker cannot see who blocked them');

-- ── Reports and moderation ──────────────────────────────────────────────────

select throws_ok(format('select public.moderate_post(%L, true, %L)', current_setting('test.post'), 'Spam'),
  '42501', null, 'hikers cannot moderate');
select lives_ok(format('select public.report_post(%L, %L)', current_setting('test.post'), 'Spam'),
  'a hiker reports a post');
select lives_ok(format('select public.report_post(%L, %L)', current_setting('test.post'), 'Spam again'),
  'reporting twice counts once');
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select public.report_post(current_setting('test.post')::uuid, 'Rude');
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select public.report_post(current_setting('test.post')::uuid, 'Off topic');
select is((select count(*)::int from public.posts where id = current_setting('test.post')::uuid), 0,
  'three reports hide the post from others');

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from public.posts where id = current_setting('test.post')::uuid), 1,
  'the author still sees their hidden post');
select throws_ok(format($$insert into public.post_likes (post_id) values (%L)$$, current_setting('test.post')),
  '42501', null, 'a hidden post cannot be liked');

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select is((select count(*)::int from public.post_reports where post_id = current_setting('test.post')::uuid), 3,
  'admin: reads the reports');
select lives_ok(format('select public.moderate_post(%L, false)', current_setting('test.post')),
  'admin: shows the post again');
reset role;
select is((select count(*)::int from public.notifications
            where user_id = 'e0000000-0000-4000-a000-000000000004' and kind = 'post_reported'), 3,
  'admins hear about each new report');

-- ── Groups ──────────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select throws_ok($$select public.create_group('ab')$$, '22023', null, 'a group needs a real name');
select set_config('test.open', public.create_group('Cordillera Weekenders', 'Weekend climbs', 'Benguet', 'open')::text, true);
select set_config('test.closed', public.create_group('Summit Chasers', null, null, 'approval')::text, true);
select is(
  (select role || ' ' || status from public.group_members where group_id = current_setting('test.open')::uuid),
  'owner active',
  'the creator owns the group'
);
select lives_ok(format('select public.pin_group_trip(%L, %L)', current_setting('test.open'), 'e3000000-0000-4000-a000-000000000002'),
  'owner: pins an upcoming departure');
select throws_ok(format('select public.pin_group_trip(%L, %L)', current_setting('test.open'), 'e3000000-0000-4000-a000-000000000001'),
  '22023', null, 'owner: cannot pin a trip that already happened');

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is(public.join_group(current_setting('test.open')::uuid), 'active', 'a hiker joins an open group at once');
select is(public.join_group(current_setting('test.closed')::uuid), 'pending', 'a hiker asks to join an approval group');
select throws_ok(format('select public.pin_group_trip(%L, %L)', current_setting('test.open'), 'e3000000-0000-4000-a000-000000000002'),
  'P0002', null, 'members cannot pin trips');
select throws_ok(
  format('select public.review_group_request(%L, %L, true)', current_setting('test.closed'), 'e0000000-0000-4000-a000-000000000002'),
  'P0002', null, 'a requester cannot approve themselves'
);
select lives_ok(
  format($$insert into public.posts (body, group_id) values ('Who''s in for Ulap?', %L)$$, current_setting('test.open')),
  'members post in their group'
);
select throws_ok(
  format($$insert into public.posts (body, group_id) values ('Let me in', %L)$$, current_setting('test.closed')),
  '42501', null, 'a pending member cannot post in the group'
);
select is(
  (select (d ->> 'member_count') || ' ' || jsonb_array_length(d -> 'requests')::text || ' ' ||
          (d -> 'trips' -> 0 ->> 'joiners')
     from public.group_detail(current_setting('test.open')::uuid) d),
  '2 0 1',
  'the group page counts members, hides requests from members, and counts joiners on a pinned trip'
);

set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is(
  (select jsonb_array_length(public.group_detail(current_setting('test.closed')::uuid) -> 'requests')),
  1,
  'owner: sees the request'
);
select lives_ok(
  format('select public.review_group_request(%L, %L, true)', current_setting('test.closed'), 'e0000000-0000-4000-a000-000000000002'),
  'owner: approves the request'
);
select throws_ok(format('select public.leave_group(%L)', current_setting('test.open')),
  '22023', null, 'the only owner cannot walk away from members');
select throws_ok(format('select public.moderate_group(%L, true, false)', current_setting('test.open')),
  '42501', null, 'owners cannot verify their own club');

reset role;
select is(
  (select m.status || ' ' || (select n.kind from public.notifications n
                               where n.user_id = 'e0000000-0000-4000-a000-000000000002' and n.kind = 'group_approved')
     from public.group_members m
    where m.group_id = current_setting('test.closed')::uuid and m.user_id = 'e0000000-0000-4000-a000-000000000002'),
  'active group_approved',
  'the requester is in and hears about it'
);
select is(
  (select count(*)::int from public.notifications
    where user_id = 'e0000000-0000-4000-a000-000000000001' and kind = 'group_request'),
  1,
  'the owner heard about the request'
);

set local role authenticated;
set local request.jwt.claims to '{"sub":"e0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select lives_ok(format('select public.moderate_group(%L, true, false)', current_setting('test.open')),
  'admin: verifies a club');

-- The owner's account goes: the other member takes over.
reset role;
delete from auth.users where id = 'e0000000-0000-4000-a000-000000000001';
select is(
  (select m.role || ' ' || g.member_count::text || ' ' || g.is_verified::text
     from public.group_members m join public.groups g on g.id = m.group_id
    where m.group_id = current_setting('test.open')::uuid and m.user_id = 'e0000000-0000-4000-a000-000000000002'),
  'owner 1 true',
  'when the last owner goes, the next member becomes the owner'
);

set local role anon;
set local request.jwt.claims to '{"role":"anon"}';
select is((select count(*)::int from public.groups where id = current_setting('test.open')::uuid), 1,
  'anon: reads groups');

select * from finish();
rollback;
