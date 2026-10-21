-- Operators upload their registration documents (DOT accreditation, mayor's permit, DTI
-- or SEC registration) so an admin can check the papers, not just the numbers, before
-- verifying. Files live in the private operator-documents bucket at <operator_id>/<file>;
-- only the operator's owners and admins can read them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('operator-documents', 'operator-documents', false, 10485760,
        array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

alter table public.operators
  add column dot_accreditation_file text,
  add column mayors_permit_file text,
  add column business_registration_file text,
  -- Each path sits in the operator's own folder, so nobody can point their operator at
  -- another operator's papers.
  add constraint operators_document_paths_ck check (
    (dot_accreditation_file is null or starts_with(dot_accreditation_file, id::text || '/'))
    and (mayors_permit_file is null or starts_with(mayors_permit_file, id::text || '/'))
    and (business_registration_file is null or starts_with(business_registration_file, id::text || '/'))
  );

-- Owners set these under the existing "Owners and admins update operator details" policy.
grant update (dot_accreditation_file, mayors_permit_file, business_registration_file)
  on public.operators to authenticated;

-- The operator a document belongs to: its path's first folder, when that's a uuid.
create function public.operator_of_document(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_name, '/', 1) ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
      and split_part(p_name, '/', 2) <> ''
    then split_part(p_name, '/', 1)::uuid
  end;
$$;

revoke execute on function public.operator_of_document(text) from public, anon, authenticated;
-- The storage policies below run it as the querying role.
grant execute on function public.operator_of_document(text) to authenticated;

-- No update policy: a replacement document is a new upload, so nothing changes silently.
create policy "Owners upload their operator's documents" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'operator-documents' and public.is_operator_owner(public.operator_of_document(name))
  );
create policy "Owners and admins read operator documents" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'operator-documents'
    and (public.is_operator_owner(public.operator_of_document(name)) or public.is_admin())
  );
create policy "Owners and admins delete operator documents" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'operator-documents'
    and (public.is_operator_owner(public.operator_of_document(name)) or public.is_admin())
  );
