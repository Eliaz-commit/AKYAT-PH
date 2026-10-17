-- Medical certificates are deleted app_config.medical_retention_days after the trip
-- ends (Manila time). Deleting storage.objects rows would leave the files behind, so
-- the purge-medical-files Edge Function lists the files with
-- list_expired_medical_files(), deletes them through the Storage API, then calls
-- clear_purged_medical_paths(). The next migration schedules it.

-- Seam for incident holds: true keeps a participant's medical files past retention.
-- There is no incidents table yet. When one lands, return true while an incident on
-- this participant's trip is open.
create function public.medical_files_on_hold(p_participant_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select false;
$$;

-- Object names in the medical-files bucket that are past retention, including
-- replaced uploads the clearance no longer points at, and orphans whose participant
-- no longer exists. Names outside the <booking_id>/<participant_id>/<file> layout
-- are left alone.
create function public.list_expired_medical_files(p_limit integer default 1000)
returns setof text
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
    from storage.objects o
    cross join lateral public.parse_medical_path(o.name) mp
    left join public.participants p on p.id = mp.participant_id and p.booking_id = mp.booking_id
    left join public.bookings b on b.id = p.booking_id
    left join public.expeditions e on e.id = b.expedition_id
   where o.bucket_id = 'medical-files'
     and mp.participant_id is not null
     and (
       p.id is null
       or (e.end_date + (select medical_retention_days from public.app_config) < public.manila_today()
           and not public.medical_files_on_hold(p.id))
     )
   order by o.name
   limit p_limit;
$$;

-- Forget the paths of purged certificates. Only clears a path once its object is
-- gone, so a file the Storage API failed to delete is retried on the next run
-- instead of being forgotten. The clearance keeps its status: it was verified, the
-- file just isn't kept. Returns how many clearances were cleared.
create function public.clear_purged_medical_paths()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.clearances c
     set file_path = null
    from public.participants p
    join public.bookings b on b.id = p.booking_id
    join public.expeditions e on e.id = b.expedition_id
   where c.participant_id = p.id
     and c.kind = 'medical'
     and c.file_path is not null
     and e.end_date + (select medical_retention_days from public.app_config) < public.manila_today()
     and not public.medical_files_on_hold(p.id)
     and not exists (
       select 1 from storage.objects o where o.bucket_id = 'medical-files' and o.name = c.file_path
     );
  get diagnostics v_count = row_count;

  -- Counts only: paths name the booking and participant.
  if v_count > 0 then
    insert into public.audit_log (action, subject_table, detail)
    values ('medical_files.purged', 'clearances', jsonb_build_object('cleared', v_count));
  end if;
  return v_count;
end;
$$;

revoke execute on function
  public.medical_files_on_hold(uuid),
  public.list_expired_medical_files(integer),
  public.clear_purged_medical_paths()
from public, anon, authenticated;

-- The Edge Function calls these with the service role key.
grant execute on function
  public.list_expired_medical_files(integer),
  public.clear_purged_medical_paths()
to service_role;
