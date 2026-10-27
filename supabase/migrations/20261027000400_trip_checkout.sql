-- Trip check-out and overdue alerts. Guides and staff check the group in at the
-- jump-off (check_in_booking) and now check it out when everyone is back. If a group that
-- set off isn't checked out by its planned return plus two hours of grace, the operator's
-- team, the trip's guide, and AkyatPH admins are alerted (in the app, by email, and by
-- push), so someone calls the guide.
--
-- The planned return is the operator's expeditions.return_by, or 8:00 PM Manila on the
-- trip's last day. Hikers' emergency contacts aren't AkyatPH users and aren't alerted.

alter table public.expeditions
  add column return_by timestamptz,
  add column returned_at timestamptz,
  add column returned_by uuid references public.profiles (id) on delete set null,
  add column overdue_alerted_at timestamptz;

-- Operators set the planned return when they create or edit a trip.
grant insert (return_by), update (return_by) on public.expeditions to authenticated;

-- Mirrored in packages/schemas/src/constants.ts (NOTIFICATION_KINDS).
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'booking_confirmed', 'booking_expired', 'booking_cancelled', 'permit_updated',
  'clearance_reviewed', 'trip_completed', 'review_replied',
  'booking_paid', 'booking_cancelled_by_hiker', 'clearance_submitted', 'review_posted',
  'member_joined', 'operator_verification', 'operator_registered',
  'payout_paid', 'guide_assigned',
  'new_follower', 'post_comment', 'group_request', 'group_approved', 'post_reported',
  'trip_overdue', 'trip_returned'
));

-- When a trip should be back: the operator's time, else 8:00 PM Manila on its last day.
create function public.trip_return_deadline(p_return_by timestamptz, p_end_date date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_return_by, (p_end_date + time '20:00') at time zone 'Asia/Manila');
$$;

-- Everyone who should hear about a group out on the trail: the operator's team, the
-- guide on the permit, and AkyatPH admins.
create function public.notify_trip_watchers(p_expedition uuid, p_kind text, p_title text, p_body text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_operator uuid;
  v_user uuid;
begin
  select e.operator_id into v_operator from public.expeditions e where e.id = p_expedition;
  perform public.notify_operator(v_operator, p_kind, p_title, p_body, '/operator/expeditions/' || p_expedition);
  for v_user in
    select g.user_id from public.permits pm join public.guides g on g.id = pm.guide_id
     where pm.expedition_id = p_expedition and g.user_id is not null
       and not exists (select 1 from public.operator_members m
                        where m.operator_id = v_operator and m.user_id = g.user_id)
  loop
    perform public.notify(v_user, p_kind, p_title, p_body, '/account');
  end loop;
  for v_user in
    select p.id from public.profiles p
     where p.is_admin
       and not exists (select 1 from public.operator_members m
                        where m.operator_id = v_operator and m.user_id = p.id)
  loop
    perform public.notify(v_user, p_kind, p_title, p_body, '/admin');
  end loop;
end;
$$;

-- A guide or staff member checks the group out once everyone is back, or undoes it.
-- A check-out after an overdue alert tells everyone who was alerted.
create function public.mark_group_returned(p_expedition uuid, p_returned boolean default true)
returns public.expeditions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.expeditions;
  v_trail text;
begin
  if not (public.can_manage_expedition(p_expedition) or public.is_trip_guide(p_expedition)) then
    raise exception 'Trip not found' using errcode = 'no_data_found', hint = 'trip_not_found';
  end if;
  select * into v_e from public.expeditions where id = p_expedition for update;
  if v_e.status not in ('published', 'completed') then
    raise exception 'This trip isn''t running' using errcode = 'invalid_parameter_value', hint = 'not_running';
  end if;
  if p_returned and not exists (
    select 1 from public.bookings b where b.expedition_id = p_expedition and b.checked_in_at is not null
  ) then
    raise exception 'Check the group in first' using errcode = 'invalid_parameter_value', hint = 'not_checked_in';
  end if;

  update public.expeditions
     set returned_at = case when p_returned then now() else null end,
         returned_by = case when p_returned then (select auth.uid()) else null end
   where id = p_expedition
  returning * into v_e;

  if p_returned and v_e.overdue_alerted_at is not null then
    select t.name into v_trail from public.trails t where t.id = v_e.trail_id;
    perform public.notify_trip_watchers(p_expedition, 'trip_returned',
      'The ' || v_trail || ' group is back',
      v_e.title || ' was checked out at ' || to_char(now() at time zone 'Asia/Manila', 'FMHH12:MI AM') || '.');
  end if;
  return v_e;
end;
$$;

-- pg_cron runs this every 10 minutes. It alerts once per trip, for groups that set off
-- (someone was checked in), aren't checked out, and are two hours past their planned
-- return. Trips over two days past it are left alone.
create function public.alert_overdue_trips()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip record;
  v_count integer := 0;
begin
  for v_trip in
    select e.id, e.title, t.name as trail,
           public.trip_return_deadline(e.return_by, e.end_date) as deadline
      from public.expeditions e
      join public.trails t on t.id = e.trail_id
     where e.status in ('published', 'completed')
       and e.returned_at is null
       and e.overdue_alerted_at is null
       and e.start_date <= public.manila_today()
       and now() > public.trip_return_deadline(e.return_by, e.end_date) + interval '2 hours'
       and now() < public.trip_return_deadline(e.return_by, e.end_date) + interval '2 days'
       and exists (select 1 from public.bookings b where b.expedition_id = e.id and b.checked_in_at is not null)
     for update of e skip locked
  loop
    update public.expeditions set overdue_alerted_at = now() where id = v_trip.id;
    perform public.notify_trip_watchers(v_trip.id, 'trip_overdue',
      'No check-out for the ' || v_trip.trail || ' group',
      format('%s was due back by %s and nobody has checked the group out. Call the guide now. If you can''t reach them, call the park or the local emergency hotline.',
             v_trip.title, to_char(v_trip.deadline at time zone 'Asia/Manila', 'Mon FMDD, FMHH12:MI AM')));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

select cron.schedule('alert-overdue-trips', '*/10 * * * *', $$select public.alert_overdue_trips()$$);

-- Where a trip stands on the trail, for its staff and guide.
create function public.trip_return_status(p_expedition uuid)
returns table (
  return_deadline timestamptz,
  returned_at timestamptz,
  overdue_alerted_at timestamptz,
  checked_in integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.can_manage_expedition(p_expedition) or public.is_trip_guide(p_expedition)) then
    raise exception 'Trip not found' using errcode = 'no_data_found', hint = 'trip_not_found';
  end if;
  return query
    select public.trip_return_deadline(e.return_by, e.end_date), e.returned_at, e.overdue_alerted_at,
           (select count(*)::integer from public.bookings b
             where b.expedition_id = e.id and b.checked_in_at is not null)
      from public.expeditions e
     where e.id = p_expedition;
end;
$$;

-- ── Function privileges ─────────────────────────────────────────────────────

revoke execute on function
  public.trip_return_deadline(timestamptz, date),
  public.notify_trip_watchers(uuid, text, text, text),
  public.mark_group_returned(uuid, boolean),
  public.alert_overdue_trips(),
  public.trip_return_status(uuid)
from public, anon, authenticated;

grant execute on function
  public.mark_group_returned(uuid, boolean),
  public.trip_return_status(uuid)
to authenticated;
grant execute on function public.alert_overdue_trips() to service_role;
