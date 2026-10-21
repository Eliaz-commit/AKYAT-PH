-- Operator registration documents: who can upload, read, and attach them.

begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

-- ── Fixtures ────────────────────────────────────────────────────────────────
-- 80…01 owner of A · 80…02 staff of A · 80…03 owner of B · 80…04 admin

insert into auth.users (id, email, aud, role, raw_user_meta_data) values
  ('80000000-0000-4000-a000-000000000001', 'owner-a@docs.local', 'authenticated', 'authenticated', '{"full_name":"Docs Owner A"}'),
  ('80000000-0000-4000-a000-000000000002', 'staff-a@docs.local', 'authenticated', 'authenticated', '{"full_name":"Docs Staff A"}'),
  ('80000000-0000-4000-a000-000000000003', 'owner-b@docs.local', 'authenticated', 'authenticated', '{"full_name":"Docs Owner B"}'),
  ('80000000-0000-4000-a000-000000000004', 'admin@docs.local',   'authenticated', 'authenticated', '{"full_name":"Docs Admin"}');
update public.profiles set is_admin = true where id = '80000000-0000-4000-a000-000000000004';

insert into public.operators (id, name, slug, verification_status, created_by) values
  ('81000000-0000-4000-a000-000000000001', 'Docs Operator A', 'docs-operator-a', 'pending', '80000000-0000-4000-a000-000000000001'),
  ('81000000-0000-4000-a000-000000000002', 'Docs Operator B', 'docs-operator-b', 'pending', '80000000-0000-4000-a000-000000000003');
insert into public.operator_members (operator_id, user_id, role)
values ('81000000-0000-4000-a000-000000000001', '80000000-0000-4000-a000-000000000002', 'staff');

select is((select public from storage.buckets where id = 'operator-documents'), false,
  'the operator-documents bucket is private');

-- ── Uploading ───────────────────────────────────────────────────────────────

set local role authenticated;
set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000001","role":"authenticated"}';
select lives_ok(
  $$insert into storage.objects (bucket_id, name) values ('operator-documents', '81000000-0000-4000-a000-000000000001/dot.pdf')$$,
  'owner: uploads into their operator''s folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('operator-documents', '81000000-0000-4000-a000-000000000002/dot.pdf')$$,
  '42501', null, 'owner: cannot upload into another operator''s folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('operator-documents', 'dot.pdf')$$,
  '42501', null, 'owner: cannot upload outside a folder'
);

set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000002","role":"authenticated"}';
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('operator-documents', '81000000-0000-4000-a000-000000000001/permit.pdf')$$,
  '42501', null, 'staff: cannot upload documents'
);

-- ── Reading ─────────────────────────────────────────────────────────────────

select is((select count(*)::int from storage.objects where bucket_id = 'operator-documents'), 0,
  'staff: cannot read the documents');

set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000003","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'operator-documents'
            and name like '81000000-0000-4000-a000-000000000001/%'), 0,
  'another operator: cannot read A''s documents');

set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000001","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'operator-documents'
            and name like '81000000-0000-4000-a000-000000000001/%'), 1,
  'owner: reads their own documents');

set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000004","role":"authenticated"}';
select is((select count(*)::int from storage.objects where bucket_id = 'operator-documents'
            and name like '81000000-0000-4000-a000-000000000001/%'), 1,
  'admin: reads the documents to verify');

-- ── Attaching them to the operator ──────────────────────────────────────────

set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000001","role":"authenticated"}';
select lives_ok(
  $$update public.operators set dot_accreditation_file = '81000000-0000-4000-a000-000000000001/dot.pdf'
     where id = '81000000-0000-4000-a000-000000000001'$$,
  'owner: attaches their DOT accreditation'
);
select throws_ok(
  $$update public.operators set mayors_permit_file = '81000000-0000-4000-a000-000000000002/permit.pdf'
     where id = '81000000-0000-4000-a000-000000000001'$$,
  '23514', null, 'owner: cannot point at another operator''s file'
);

set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000003","role":"authenticated"}';
update public.operators set dot_accreditation_file = null where id = '81000000-0000-4000-a000-000000000001';
reset role;
select is((select dot_accreditation_file from public.operators where id = '81000000-0000-4000-a000-000000000001'),
  '81000000-0000-4000-a000-000000000001/dot.pdf', 'another operator: cannot change A''s documents');

set local role authenticated;
set local request.jwt.claims to '{"sub":"80000000-0000-4000-a000-000000000002","role":"authenticated"}';
update public.operators set dot_accreditation_file = null where id = '81000000-0000-4000-a000-000000000001';
reset role;
select is((select dot_accreditation_file from public.operators where id = '81000000-0000-4000-a000-000000000001'),
  '81000000-0000-4000-a000-000000000001/dot.pdf', 'staff: cannot change the documents');

select * from finish();
rollback;
