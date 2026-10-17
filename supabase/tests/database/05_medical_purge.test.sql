-- Medical-file retention: which certificates the daily purge deletes, how their
-- paths are cleared afterwards, the incident-hold seam, and the schedule.
-- Fixture paths all start with e4000000- so real dev-project files never count.

begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- Trips ended 31 days ago (past retention), 30 days ago (last day kept), and next month.
-- p1, p2 on the old trip · p3 on the edge trip · p4 on the future trip

update public.app_config set medical_retention_days = 30;

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('e0000000-0000-4000-a000-000000000001', 'owner@purge.local', 'authenticated', 'authenticated', '{"full_name":"Purge Owner"}'),
  ('e0000000-0000-4000-a000-000000000002', 'hiker@purge.local', 'authenticated', 'authenticated', '{"full_name":"Purge Hiker"}');

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('e1000000-0000-4000-a000-000000000001', 'Purge Operator', 'purge-operator', 'verified', 'e0000000-0000-4000-a000-000000000001');
insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published) values
  ('e2000000-0000-4000-a000-000000000001', 'purge-trail', 'Purge Trail', 'Mt. Purge', 'CAR', 'Benguet', 2000, 3, true);

insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity, price_php, status) values
  ('e3000000-0000-4000-a000-000000000001', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Purge Old', public.manila_today() - 32, public.manila_today() - 31, 10, 3000, 'completed'),
  ('e3000000-0000-4000-a000-000000000002', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Purge Edge', public.manila_today() - 31, public.manila_today() - 30, 10, 3000, 'completed'),
  ('e3000000-0000-4000-a000-000000000003', 'e2000000-0000-4000-a000-000000000001', 'e1000000-0000-4000-a000-000000000001',
   'Purge Future', public.manila_today() + 30, public.manila_today() + 31, 10, 3000, 'published');

insert into public.bookings (id, expedition_id, booker_id, seats, total_php, status, consent_at) values
  ('e4000000-0000-4000-a000-000000000001', 'e3000000-0000-4000-a000-000000000001', 'e0000000-0000-4000-a000-000000000002', 2, 6000, 'completed', now()),
  ('e4000000-0000-4000-a000-000000000002', 'e3000000-0000-4000-a000-000000000002', 'e0000000-0000-4000-a000-000000000002', 1, 3000, 'completed', now()),
  ('e4000000-0000-4000-a000-000000000003', 'e3000000-0000-4000-a000-000000000003', 'e0000000-0000-4000-a000-000000000002', 1, 3000, 'confirmed', now());

insert into public.participants (id, booking_id, full_name, birthdate, emergency_contact_name, emergency_contact_phone, is_booker) values
  ('e5000000-0000-4000-a000-000000000001', 'e4000000-0000-4000-a000-000000000001', 'Purge One',   '1990-01-01', 'Kin', '09170000001', true),
  ('e5000000-0000-4000-a000-000000000002', 'e4000000-0000-4000-a000-000000000001', 'Purge Two',   '1990-01-01', 'Kin', '09170000001', false),
  ('e5000000-0000-4000-a000-000000000003', 'e4000000-0000-4000-a000-000000000002', 'Purge Three', '1990-01-01', 'Kin', '09170000001', true),
  ('e5000000-0000-4000-a000-000000000004', 'e4000000-0000-4000-a000-000000000003', 'Purge Four',  '1990-01-01', 'Kin', '09170000001', true);

update public.clearances
   set status = 'verified', file_path = p.booking_id || '/' || p.id || '/cert.pdf'
  from public.participants p
 where p.id = participant_id and kind = 'medical' and p.booking_id::text like 'e4000000-%';

-- Object rows stand in for uploaded files. p1's and p4's objects are already gone
-- (p1's was purged; p4 points at a path with no object).
insert into storage.objects (bucket_id, name) values
  ('medical-files', 'e4000000-0000-4000-a000-000000000001/e5000000-0000-4000-a000-000000000002/cert.pdf'),
  ('medical-files', 'e4000000-0000-4000-a000-000000000001/e5000000-0000-4000-a000-000000000002/replaced.pdf'),
  ('medical-files', 'e4000000-0000-4000-a000-000000000002/e5000000-0000-4000-a000-000000000003/cert.pdf'),
  ('medical-files', 'e4000000-0000-4000-a000-000000000099/e5000000-0000-4000-a000-000000000099/cert.pdf'),
  ('medical-files', 'e4000000-misc/notes.pdf'),
  ('trail-photos',  'e4000000-0000-4000-a000-000000000001/e5000000-0000-4000-a000-000000000001/cert.pdf');

-- ── Function privileges ─────────────────────────────────────────────────────

select ok(not has_function_privilege('anon', 'public.list_expired_medical_files(integer)', 'execute'),
  'anon: cannot list expired medical files');
select ok(not has_function_privilege('authenticated', 'public.list_expired_medical_files(integer)', 'execute'),
  'authenticated: cannot list expired medical files');
select ok(not has_function_privilege('authenticated', 'public.clear_purged_medical_paths()', 'execute'),
  'authenticated: cannot clear medical file paths');
select ok(not has_function_privilege('authenticated', 'public.medical_files_on_hold(uuid)', 'execute'),
  'authenticated: cannot call the incident-hold check');
select ok(not has_function_privilege('authenticated', 'public.request_medical_purge()', 'execute'),
  'authenticated: cannot trigger the purge');
select ok(has_function_privilege('service_role', 'public.list_expired_medical_files(integer)', 'execute')
      and has_function_privilege('service_role', 'public.clear_purged_medical_paths()', 'execute'),
  'service_role: can list and clear (the Edge Function)');

-- ── Listing ─────────────────────────────────────────────────────────────────

set local role service_role;

select set_eq(
  $$select name from public.list_expired_medical_files(1000) name where name like 'e4000000-%'$$,
  array[
    'e4000000-0000-4000-a000-000000000001/e5000000-0000-4000-a000-000000000002/cert.pdf',
    'e4000000-0000-4000-a000-000000000001/e5000000-0000-4000-a000-000000000002/replaced.pdf',
    'e4000000-0000-4000-a000-000000000099/e5000000-0000-4000-a000-000000000099/cert.pdf'
  ],
  'lists past-retention files, replaced uploads, and orphans; not the last day kept, future trips, other layouts, or other buckets'
);

select is((select count(*) from public.list_expired_medical_files(1)), 1::bigint,
  'returns at most p_limit paths');

reset role;

update public.app_config set medical_retention_days = 29;
select ok(
  'e4000000-0000-4000-a000-000000000002/e5000000-0000-4000-a000-000000000003/cert.pdf'
    in (select public.list_expired_medical_files(1000)),
  'retention follows app_config.medical_retention_days'
);
update public.app_config set medical_retention_days = 30;

-- An open incident (stubbed here) keeps p2's files.
create or replace function public.medical_files_on_hold(p_participant_id uuid)
returns boolean language sql stable set search_path = ''
as $$ select p_participant_id = 'e5000000-0000-4000-a000-000000000002'::uuid; $$;

select is_empty(
  $$select name from public.list_expired_medical_files(1000) name
     where name like 'e4000000-0000-4000-a000-000000000001/e5000000-0000-4000-a000-000000000002/%'$$,
  'files on hold for an incident are not listed'
);

create or replace function public.medical_files_on_hold(p_participant_id uuid)
returns boolean language sql stable set search_path = ''
as $$ select false; $$;

-- ── Clearing paths ──────────────────────────────────────────────────────────

set local role service_role;
select public.clear_purged_medical_paths();
reset role;

select is(
  (select file_path from public.clearances where participant_id = 'e5000000-0000-4000-a000-000000000001' and kind = 'medical'),
  null,
  'clears the path once the past-retention file is gone'
);
select is(
  (select status::text from public.clearances where participant_id = 'e5000000-0000-4000-a000-000000000001' and kind = 'medical'),
  'verified',
  'the clearance keeps its status'
);
select isnt(
  (select file_path from public.clearances where participant_id = 'e5000000-0000-4000-a000-000000000002' and kind = 'medical'),
  null,
  'keeps the path while the file is still in storage, so a failed delete is retried'
);
select isnt(
  (select file_path from public.clearances where participant_id = 'e5000000-0000-4000-a000-000000000004' and kind = 'medical'),
  null,
  'keeps paths within retention even when the object is missing'
);
select ok(
  exists (
    select 1 from public.audit_log
     where action = 'medical_files.purged' and created_at = now()
       and (detail->>'cleared')::int >= 1 and detail::text not like '%e4000000%'
  ),
  'records how many paths were cleared in the audit log, without the paths'
);

-- ── Schedule ────────────────────────────────────────────────────────────────

select results_eq(
  $$select schedule, command from cron.job where jobname = 'purge-medical-files'$$,
  $$values ('0 19 * * *'::text, 'select public.request_medical_purge()'::text)$$,
  'pg_cron runs the purge daily at 03:00 Manila'
);

-- Uses the project's Vault secrets when set, else stand-ins for this transaction.
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'purge_medical_files_url') then
    perform vault.create_secret('https://example.test/functions/v1/purge-medical-files', 'purge_medical_files_url');
  end if;
  if not exists (select 1 from vault.secrets where name = 'service_role_key') then
    perform vault.create_secret('test-service-key', 'service_role_key');
  end if;
end;
$$;

select set_config('test.request', public.request_medical_purge()::text, true);

-- ok() rather than results_eq so a failure never prints the key.
select ok(
  exists (
    select 1 from net.http_request_queue q
     where q.id = current_setting('test.request')::bigint
       and q.method = 'POST'
       and q.url = (select decrypted_secret from vault.decrypted_secrets where name = 'purge_medical_files_url')
       and q.headers->>'Authorization'
           = 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
  ),
  'request_medical_purge posts to the Vault URL with the Vault key'
);

select * from finish();
rollback;
