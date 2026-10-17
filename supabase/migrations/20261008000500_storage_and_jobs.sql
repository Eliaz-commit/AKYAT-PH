-- Storage buckets, their access rules, and scheduled jobs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('trail-photos', 'trail-photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp']),
  ('medical-files', 'medical-files', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- Medical files live at medical-files/<booking_id>/<participant_id>/<file>.
-- Returns the booking and participant ids from a path, or nulls if it doesn't match.
create function public.parse_medical_path(p_name text, out booking_id uuid, out participant_id uuid)
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
  v_uuid constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if coalesce(array_length(v_parts, 1), 0) = 3 and v_parts[1] ~ v_uuid and v_parts[2] ~ v_uuid then
    booking_id := v_parts[1]::uuid;
    participant_id := v_parts[2]::uuid;
  end if;
end;
$$;

-- The booker may upload while the booking is active, only into their own participants' folders.
create function public.can_write_medical_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.parse_medical_path(p_name) mp
    join public.participants p on p.id = mp.participant_id and p.booking_id = mp.booking_id
    join public.bookings b on b.id = p.booking_id
    where b.booker_id = (select auth.uid()) and b.status in ('held', 'confirmed')
  );
$$;

create function public.can_read_medical_file(p_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.parse_medical_path(p_name) mp
    join public.participants p on p.id = mp.participant_id and p.booking_id = mp.booking_id
    where public.owns_booking(p.booking_id) or public.can_manage_booking(p.booking_id)
  );
$$;

create policy "Trail photos are public" on storage.objects
  for select to anon, authenticated using (bucket_id = 'trail-photos');
create policy "Admins upload trail photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'trail-photos' and public.is_admin());
create policy "Admins replace trail photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'trail-photos' and public.is_admin())
  with check (bucket_id = 'trail-photos' and public.is_admin());
create policy "Admins delete trail photos" on storage.objects
  for delete to authenticated using (bucket_id = 'trail-photos' and public.is_admin());

-- No update policy: a replacement certificate is a new upload, so nothing is overwritten silently.
create policy "Bookers upload medical files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'medical-files' and public.can_write_medical_file(name));
create policy "Bookers and operator staff read medical files" on storage.objects
  for select to authenticated
  using (bucket_id = 'medical-files' and public.can_read_medical_file(name));
create policy "Bookers and admins delete medical files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'medical-files' and (public.can_write_medical_file(name) or public.is_admin()));

-- Release unpaid holds every minute.
select cron.schedule('expire-booking-holds', '* * * * *', $$select public.expire_holds()$$);

-- Purging medical files after app_config.medical_retention_days needs the Storage API
-- (deleting storage.objects rows leaves the files behind), so it ships in Phase 3 as an
-- Edge Function on a schedule.
