-- hold_seats refuses future and over-120-year birthdates and still takes real ones.

begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('f6000000-0000-4000-a000-000000000001', 'owner@birth.local', 'authenticated', 'authenticated', '{"full_name":"Birth Owner"}'),
  ('f6000000-0000-4000-a000-000000000002', 'hiker@birth.local', 'authenticated', 'authenticated', '{"full_name":"Birth Hiker"}');
insert into public.operators (id, name, slug, verification_status, created_by)
values ('f6100000-0000-4000-a000-000000000001', 'Birth Operator', 'birth-operator', 'verified',
        'f6000000-0000-4000-a000-000000000001');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published)
values ('f6200000-0000-4000-a000-000000000001', 'birth-trail', 'Birth Trail', 'Mt. Birth', 'CAR', 'Benguet', 2000, 3, true);
insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status)
values ('f6300000-0000-4000-a000-000000000001', 'f6200000-0000-4000-a000-000000000001', 'f6100000-0000-4000-a000-000000000001',
        'Birth Trip', public.manila_today() + 10, public.manila_today() + 11, 10, 2500, 'published');

create function pg_temp.party(p_birthdate date) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'full_name', 'Birth Hiker', 'birthdate', p_birthdate, 'emergency_contact_name', 'Kin',
    'emergency_contact_phone', '09170000009', 'is_booker', true));
$$;

set local role authenticated;
set local request.jwt.claims to '{"sub":"f6000000-0000-4000-a000-000000000002","role":"authenticated"}';

select throws_ok(
  $$ select public.hold_seats('f6300000-0000-4000-a000-000000000001', pg_temp.party(public.manila_today() + 1), true) $$,
  '22023', 'Birthdate must be a real date of birth', 'a future birthdate is refused');
select throws_ok(
  $$ select public.hold_seats('f6300000-0000-4000-a000-000000000001', pg_temp.party((public.manila_today() - interval '121 years')::date), true) $$,
  '22023', 'Birthdate must be a real date of birth', 'a birthdate over 120 years ago is refused');
select is(
  (select seats_taken from public.expeditions where id = 'f6300000-0000-4000-a000-000000000001'), 0,
  'a refused booking takes no seats');
select lives_ok(
  $$ select public.hold_seats('f6300000-0000-4000-a000-000000000001', pg_temp.party(public.manila_today()), true) $$,
  'a birthdate of today is accepted');
select lives_ok(
  $$ select public.hold_seats('f6300000-0000-4000-a000-000000000001', pg_temp.party('1995-05-05'), true) $$,
  'a normal birthdate is accepted');

select * from finish();
rollback;
