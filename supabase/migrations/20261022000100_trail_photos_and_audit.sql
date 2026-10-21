-- Trail photos, and an audit trail for admin edits to the catalog. Admins upload a cover
-- photo to the public trail-photos bucket and edit trails from the web admin; every
-- change made by a signed-in user lands in the audit log (design doc: every admin action
-- is logged).

-- The trail's cover photo in the public trail-photos bucket, at <trail_id>/<file>.
alter table public.trails
  add column photo_path text
  constraint trails_photo_path_ck check (photo_path is null or starts_with(photo_path, id::text || '/'));

-- Logs inserts, updates (with the names of the changed columns, not their values), and
-- deletes. Seeds and migrations run without a signed-in user and aren't logged.
create function public.audit_catalog_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := to_jsonb(coalesce(new, old));
  v_changed text[];
begin
  if auth.uid() is null then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into v_changed
      from jsonb_each(to_jsonb(new)) n
     where n.key <> 'updated_at' and n.value is distinct from (to_jsonb(old) -> n.key);
    if v_changed is null then
      return null;
    end if;
  end if;

  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values (
    auth.uid(),
    rtrim(tg_table_name, 's') || '.' || case tg_op when 'INSERT' then 'created' when 'UPDATE' then 'updated' else 'deleted' end,
    tg_table_name,
    (v_row ->> 'id')::uuid,
    jsonb_strip_nulls(jsonb_build_object(
      'name', v_row ->> 'name',
      'trail_id', v_row ->> 'trail_id',
      'changed', to_jsonb(v_changed)
    ))
  );
  return null;
end;
$$;

revoke execute on function public.audit_catalog_change() from public, anon, authenticated;

create trigger trails_audit after insert or update or delete on public.trails
  for each row execute function public.audit_catalog_change();
create trigger waypoints_audit after insert or update or delete on public.waypoints
  for each row execute function public.audit_catalog_change();
