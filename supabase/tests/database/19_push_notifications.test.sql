-- Push notifications: phones register their tokens, notifications queue for the phones of
-- their recipient, and only the Edge Function (service_role) reads the queue.

begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('f0000000-0000-4000-a000-000000000001', 'one@push.local', 'authenticated', 'authenticated', '{"full_name":"Push One"}'),
  ('f0000000-0000-4000-a000-000000000002', 'two@push.local', 'authenticated', 'authenticated', '{"full_name":"Push Two"}');

select ok(not has_function_privilege('authenticated', 'public.claim_notification_pushes(integer)', 'execute'),
  'hikers cannot read the push queue');
select ok(has_function_privilege('service_role', 'public.claim_notification_pushes(integer)', 'execute'),
  'the Edge Function can read the push queue');
select ok(not has_function_privilege('anon', 'public.register_push_token(text, text)', 'execute'),
  'anon cannot register a phone');

set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000001","role":"authenticated"}';

select lives_ok($$select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', 'ios')$$,
  'a hiker registers their phone');
select throws_ok($$select public.register_push_token('not-a-token', 'ios')$$,
  '23514', null, 'only Expo push tokens are kept');
select throws_ok($$insert into public.push_tokens (token, user_id, platform)
                   values ('ExponentPushToken[bbbbbbbbbbbbbbbbbbbbbb]', 'f0000000-0000-4000-a000-000000000002', 'ios')$$,
  '42501', null, 'hikers cannot write tokens directly');
select is((select count(*)::int from public.push_tokens), 1, 'a hiker sees their phone');

set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select is((select count(*)::int from public.push_tokens), 0, 'another hiker cannot see it');
select lives_ok($$select public.unregister_push_token('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]')$$,
  'another hiker''s unregister is a no-op');

reset role;
select is((select user_id::text from public.push_tokens where token = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]'),
  'f0000000-0000-4000-a000-000000000001', 'the phone still belongs to the first hiker');

-- A notification for someone with a phone queues; for someone without, it skips.
select public.notify('f0000000-0000-4000-a000-000000000001', 'trip_completed', 'Pushed', null, '/bookings', false);
select public.notify('f0000000-0000-4000-a000-000000000002', 'trip_completed', 'Not pushed', null, '/bookings', false);
select is(
  (select string_agg(title || ':' || push_status, ',' order by title) from public.notifications
    where user_id in ('f0000000-0000-4000-a000-000000000001', 'f0000000-0000-4000-a000-000000000002')),
  'Not pushed:skipped,Pushed:pending',
  'only recipients with a phone queue a push'
);

set local role service_role;
select is(
  (select tokens[1] from public.claim_notification_pushes(100) where title = 'Pushed'),
  'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]',
  'the Edge Function claims the push with the phones to send to'
);
reset role;

-- The same phone signs in to the second account: it moves.
set local role authenticated;
set local request.jwt.claims to '{"sub":"f0000000-0000-4000-a000-000000000002","role":"authenticated"}';
select public.register_push_token('ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]', 'ios');
reset role;
select is((select user_id::text from public.push_tokens where token = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]'),
  'f0000000-0000-4000-a000-000000000002', 'a phone moves to the account signed in on it');

set local role service_role;
select public.finish_notification_pushes('{}', '{}', '{ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]}');
reset role;
select is((select count(*)::int from public.push_tokens where token = 'ExponentPushToken[aaaaaaaaaaaaaaaaaaaaaa]'), 0,
  'phones Expo says are gone are forgotten');

select * from finish();
rollback;
