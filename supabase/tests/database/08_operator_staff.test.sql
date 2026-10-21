-- Operator teams: invites, accepting, the team list, roles, leaving, and what staff
-- may change (owners set up trips; staff run them).

begin;
create extension if not exists pgtap with schema extensions;
select plan(40);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- a0…01 owner of A · a0…02 staff of A · a0…03 invitee · a0…04 stranger · a0…05 owner of B

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('a0000000-0000-4000-a000-000000000001', 'owner@team.local',     'authenticated', 'authenticated', '{"full_name":"Team Owner A"}'),
  ('a0000000-0000-4000-a000-000000000002', 'staff@team.local',     'authenticated', 'authenticated', '{"full_name":"Team Staff A"}'),
  ('a0000000-0000-4000-a000-000000000003', 'new.guide@team.local', 'authenticated', 'authenticated', '{"full_name":"Team Newcomer"}'),
  ('a0000000-0000-4000-a000-000000000004', 'stranger@team.local',  'authenticated', 'authenticated', '{"full_name":"Team Stranger"}'),
  ('a0000000-0000-4000-a000-000000000005', 'owner-b@team.local',   'authenticated', 'authenticated', '{"full_name":"Team Owner B"}');

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('a1000000-0000-4000-a000-000000000001', 'Team Operator A', 'team-operator-a', 'verified', 'a0000000-0000-4000-a000-000000000001'),
  ('a1000000-0000-4000-a000-000000000002', 'Team Operator B', 'team-operator-b', 'verified', 'a0000000-0000-4000-a000-000000000005');
insert into public.operator_members (operator_id, user_id, role)
values ('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000002', 'staff');

insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('a2000000-0000-4000-a000-000000000001', 'team-trail', 'Team Trail', 'Mt. Team', 'CAR', 'Benguet', 2000, 3, true);
-- E is published · D is a draft
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('a3000000-0000-4000-a000-000000000001', 'a2000000-0000-4000-a000-000000000001', 'a1000000-0000-4000-a000-000000000001',
   'Team E', public.manila_today() + 10, public.manila_today() + 11, 10, 3000, 'published'),
  ('a3000000-0000-4000-a000-000000000002', 'a2000000-0000-4000-a000-000000000001', 'a1000000-0000-4000-a000-000000000001',
   'Team D', public.manila_today() + 20, public.manila_today() + 21, 10, 3000, 'draft');

set local role authenticated;

-- ── Membership changes only through invites and the team functions ─────────

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$insert into public.operator_members (operator_id, user_id, role)
    values ('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000004', 'staff')$$,
  '42501', null, 'owner: cannot add someone without an invite'
);
select throws_ok(
  $$update public.operator_members set role = 'owner' where user_id = 'a0000000-0000-4000-a000-000000000002'$$,
  '42501', null, 'owner: cannot change roles directly'
);
select throws_ok(
  $$delete from public.operator_members where user_id = 'a0000000-0000-4000-a000-000000000002'$$,
  '42501', null, 'owner: cannot remove members directly'
);

-- ── Inviting ────────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  $$select public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'someone@team.local')$$,
  '42501', null, 'staff: cannot invite people'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  $$select public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'someone@team.local')$$,
  '42501', null, 'another operator''s owner: cannot invite people to A'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$select public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'not-an-email')$$,
  '22023', null, 'owner: needs a real email address'
);
select throws_ok(
  $$select public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'Staff@Team.local')$$,
  '23505', null, 'owner: cannot invite someone already on the team'
);
select set_config('test.first',
  (select token from public.create_operator_invite('a1000000-0000-4000-a000-000000000001', '  New.Guide@Team.local ')), true);
select is((select email from public.operator_invites where token = current_setting('test.first')), 'new.guide@team.local',
  'owner: invites by email, stored lowercase');
select set_config('test.token',
  (select token from public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'new.guide@team.local')), true);
select is(
  (select count(*)::int from public.operator_invites
    where operator_id = 'a1000000-0000-4000-a000-000000000001' and accepted_at is null and revoked_at is null),
  1, 'inviting the same address again replaces the open invite'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select is((select count(*)::int from public.operator_invites where operator_id = 'a1000000-0000-4000-a000-000000000001'), 0,
  'another operator: cannot see A''s invites');

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.operator_invites where operator_id = 'a1000000-0000-4000-a000-000000000001'), 0,
  'staff: cannot see invite links');

-- ── Accepting ───────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select results_eq(
  format('select operator_name, role::text, email, status from public.preview_operator_invite(%L)', current_setting('test.token')),
  $$values ('Team Operator A'::text, 'staff'::text, 'new.guide@team.local'::text, 'open'::text)$$,
  'invitee: the link shows who invited them, as what'
);
select throws_ok(
  format('select public.accept_operator_invite(%L)', current_setting('test.first')),
  'P0002', null, 'a replaced link stops working'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  format('select public.accept_operator_invite(%L)', current_setting('test.token')),
  '42501', null, 'someone signed in with another email cannot accept'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is(public.accept_operator_invite(current_setting('test.token')), 'a1000000-0000-4000-a000-000000000001'::uuid,
  'invitee: joins the team');
select is(
  (select role::text from public.operator_members
    where operator_id = 'a1000000-0000-4000-a000-000000000001' and user_id = 'a0000000-0000-4000-a000-000000000003'),
  'staff', 'with the role they were invited as'
);
select throws_ok(
  format('select public.accept_operator_invite(%L)', current_setting('test.token')),
  '22023', null, 'an invite works once'
);

-- An invite past its week.
set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select set_config('test.expired',
  (select token from public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'stranger@team.local')), true);
reset role;
update public.operator_invites set expires_at = now() - interval '1 minute' where token = current_setting('test.expired');
set local role authenticated;
set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000004","role":"authenticated"}';
select throws_ok(
  format('select public.accept_operator_invite(%L)', current_setting('test.expired')),
  '22023', null, 'an expired invite cannot be accepted'
);

-- Someone already on a team.
set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select set_config('test.taken',
  (select token from public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'owner-b@team.local')), true);
set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select throws_ok(
  format('select public.accept_operator_invite(%L)', current_setting('test.taken')),
  '23505', null, 'someone on another operator''s team cannot join a second'
);

-- Revoking.
set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select set_config('test.later',
  (select id::text from public.create_operator_invite('a1000000-0000-4000-a000-000000000001', 'later@team.local')), true);
select lives_ok(format('select public.revoke_operator_invite(%L::uuid)', current_setting('test.later')),
  'owner: revokes an invite');
select is(
  (select p.status from public.operator_invites i, public.preview_operator_invite(i.token) p
    where i.id = current_setting('test.later')::uuid),
  'revoked', 'a revoked link says so'
);

-- ── The team ────────────────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from public.operator_team('a1000000-0000-4000-a000-000000000001')), 3,
  'staff: sees the whole team');
select is((select full_name from public.operator_team('a1000000-0000-4000-a000-000000000001') limit 1), 'Team Owner A',
  'with names, owners first');

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000005","role":"authenticated"}';
select is((select count(*)::int from public.operator_team('a1000000-0000-4000-a000-000000000001')), 0,
  'another operator: cannot see A''s team');

-- ── Roles and leaving ───────────────────────────────────────────────────────

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  $$select public.set_operator_member_role('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000003', 'owner')$$,
  '42501', null, 'staff: cannot change roles'
);
select throws_ok(
  $$select public.remove_operator_member('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000001')$$,
  '42501', null, 'staff: cannot remove others'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select throws_ok(
  $$select public.set_operator_member_role('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000001', 'staff')$$,
  '22023', null, 'the last owner cannot step down'
);
select throws_ok(
  $$select public.remove_operator_member('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000001')$$,
  '22023', null, 'the last owner cannot leave'
);
select lives_ok(
  $$select public.set_operator_member_role('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000003', 'owner')$$,
  'owner: makes a teammate an owner'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000003","role":"authenticated"}';
select lives_ok(
  $$select public.set_operator_member_role('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000003', 'staff')$$,
  'an owner can step down while another owner remains'
);
select is(
  (select role::text from public.operator_members
    where operator_id = 'a1000000-0000-4000-a000-000000000001' and user_id = 'a0000000-0000-4000-a000-000000000003'),
  'staff', 'and is staff again'
);
select lives_ok(
  $$select public.remove_operator_member('a1000000-0000-4000-a000-000000000001', 'a0000000-0000-4000-a000-000000000003')$$,
  'staff: can leave the team'
);
select is(
  (select count(*)::int from public.operator_team('a1000000-0000-4000-a000-000000000001')), 0,
  'and no longer sees it'
);

-- ── Owners set up trips; staff run them ─────────────────────────────────────

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  $$insert into public.expeditions (trail_id, operator_id, title, start_date, end_date, capacity, price_php)
    values ('a2000000-0000-4000-a000-000000000001', 'a1000000-0000-4000-a000-000000000001', 'Staff Trip',
            public.manila_today() + 30, public.manila_today() + 31, 10, 100)$$,
  '42501', null, 'staff: cannot create a trip'
);
update public.expeditions set price_php = 1 where id = 'a3000000-0000-4000-a000-000000000001';
select is((select price_php from public.expeditions where id = 'a3000000-0000-4000-a000-000000000001'), 3000.00,
  'staff: cannot change a trip''s price');
delete from public.expeditions where id = 'a3000000-0000-4000-a000-000000000002';
select is((select count(*)::int from public.expeditions where id = 'a3000000-0000-4000-a000-000000000002'), 1,
  'staff: cannot delete a draft');
select throws_ok(
  $$select public.cancel_expedition('a3000000-0000-4000-a000-000000000001', 'Rain')$$,
  '42501', null, 'staff: cannot cancel a trip'
);
select lives_ok(
  $$select public.advance_permit('a3000000-0000-4000-a000-000000000001', 'pamb_pending', 'LGU-9')$$,
  'staff: still moves the permit'
);

set local request.jwt.claims to '{"sub":"a0000000-0000-4000-a000-000000000001","role":"authenticated"}';
select lives_ok(
  $$update public.expeditions set price_php = 4500 where id = 'a3000000-0000-4000-a000-000000000001'$$,
  'owner: edits a trip'
);
select is((select price_php from public.expeditions where id = 'a3000000-0000-4000-a000-000000000001'), 4500.00,
  'and the new price holds');

select * from finish();
rollback;
