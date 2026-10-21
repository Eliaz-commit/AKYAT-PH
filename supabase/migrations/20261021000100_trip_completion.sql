-- Trips end. After a trip's last day (Manila time), a daily job marks it completed along
-- with its paid bookings, so it leaves the operator's upcoming lists and the hiker's
-- booking reads as done. A completed or cancelled trip is final: it can't be cancelled
-- again and its permit no longer moves.

-- Closes every published trip whose end date is before today in Manila. Confirmed and
-- checked-in bookings complete (checked_in_at keeps who showed up), and any hold the
-- expiry job missed is released. Trips complete whatever their permit stage: an operator
-- who didn't run a trip cancels it, which refunds the hikers. Each run looks at every
-- past trip, so a missed run is caught up by the next. Returns how many trips it closed.
create function public.complete_finished_expeditions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  select coalesce(array_agg(id), '{}') into v_ids
    from public.expeditions
   where status = 'published' and end_date < public.manila_today();
  if cardinality(v_ids) = 0 then
    return 0;
  end if;

  with expired as (
    update public.bookings
       set status = 'expired', hold_expires_at = null
     where expedition_id = any (v_ids) and status = 'held'
    returning expedition_id, seats
  )
  update public.expeditions e
     set seats_taken = e.seats_taken - x.seats
    from (select expedition_id, sum(seats)::integer as seats from expired group by expedition_id) x
   where e.id = x.expedition_id;

  update public.bookings
     set status = 'completed'
   where expedition_id = any (v_ids) and status in ('confirmed', 'checked_in');

  update public.expeditions set status = 'completed' where id = any (v_ids);

  return cardinality(v_ids);
end;
$$;

revoke execute on function public.complete_finished_expeditions() from public, anon, authenticated;
grant execute on function public.complete_finished_expeditions() to service_role;

-- Daily at 00:05 Manila (16:05 UTC), just after the date changes.
select cron.schedule(
  'complete-finished-expeditions', '5 16 * * *', $$select public.complete_finished_expeditions()$$
);

-- ── Finished trips stay finished ────────────────────────────────────────────
-- Same as before, plus the trip must still be a draft or published.

create or replace function public.cancel_expedition(p_expedition_id uuid, p_reason text)
returns public.expeditions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.expeditions;
begin
  if not public.can_manage_expedition(p_expedition_id) then
    raise exception 'Expedition not found' using errcode = 'no_data_found', hint = 'expedition_not_found';
  end if;
  select * into v_e from public.expeditions where id = p_expedition_id for update;
  if v_e.status not in ('draft', 'published') then
    raise exception 'A % trip cannot be cancelled', v_e.status
      using errcode = 'invalid_parameter_value', hint = 'expedition_closed';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Give hikers a reason' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  perform public._cancel_expedition(p_expedition_id, left(p_reason, 500));
  select * into v_e from public.expeditions where id = p_expedition_id;
  return v_e;
end;
$$;

create or replace function public.advance_permit(
  p_expedition_id uuid,
  p_to_stage public.permit_stage,
  p_ref text default null,
  p_guide_id uuid default null,
  p_note text default null
)
returns public.permits
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pm public.permits;
  v_from public.permit_stage;
  v_operator uuid;
  v_status public.expedition_status;
  v_ok boolean;
begin
  if not public.can_manage_expedition(p_expedition_id) then
    raise exception 'Expedition not found' using errcode = 'no_data_found', hint = 'expedition_not_found';
  end if;

  select * into v_pm from public.permits where expedition_id = p_expedition_id for update;
  select operator_id, status into v_operator, v_status from public.expeditions where id = p_expedition_id;
  if v_status not in ('draft', 'published') then
    raise exception 'The permit of a % trip no longer changes', v_status
      using errcode = 'invalid_parameter_value', hint = 'expedition_closed';
  end if;
  v_from := v_pm.stage;

  v_ok := case
    when p_to_stage = 'rejected' then v_from in ('lgu_pending', 'pamb_pending', 'guide_pending')
    when v_from = 'lgu_pending' then p_to_stage = 'pamb_pending'
    when v_from = 'pamb_pending' then p_to_stage = 'guide_pending'
    when v_from = 'guide_pending' then p_to_stage = 'cleared'
    else false
  end;
  if not v_ok then
    raise exception 'A permit cannot move from % to %', v_pm.stage, p_to_stage
      using errcode = 'invalid_parameter_value', hint = 'invalid_transition';
  end if;

  if p_to_stage = 'rejected' and coalesce(trim(p_note), '') = '' then
    raise exception 'Say why the permit was rejected' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;

  if p_to_stage = 'cleared' then
    if p_guide_id is null and v_pm.guide_id is null then
      raise exception 'Assign a guide before clearing' using errcode = 'invalid_parameter_value', hint = 'guide_required';
    end if;
    if p_guide_id is not null and not exists (
      select 1 from public.guides g where g.id = p_guide_id and g.operator_id = v_operator
    ) then
      raise exception 'Guide not found' using errcode = 'no_data_found', hint = 'guide_not_found';
    end if;
  end if;

  update public.permits set
    stage = p_to_stage,
    lgu_ref = case when v_from = 'lgu_pending' and p_to_stage = 'pamb_pending' then coalesce(p_ref, lgu_ref) else lgu_ref end,
    pamb_ref = case when v_from = 'pamb_pending' and p_to_stage = 'guide_pending' then coalesce(p_ref, pamb_ref) else pamb_ref end,
    guide_id = coalesce(p_guide_id, guide_id),
    rejected_reason = case when p_to_stage = 'rejected' then left(p_note, 500) else rejected_reason end,
    cleared_at = case when p_to_stage = 'cleared' then now() else cleared_at end
  where id = v_pm.id
  returning * into v_pm;

  insert into public.permit_events (permit_id, from_stage, to_stage, actor_id, note)
  values (v_pm.id, v_from, p_to_stage, auth.uid(), left(p_note, 500));

  if p_to_stage = 'rejected' then
    perform public._cancel_expedition(p_expedition_id, 'Permit rejected: ' || left(p_note, 450));
  end if;

  return v_pm;
end;
$$;
