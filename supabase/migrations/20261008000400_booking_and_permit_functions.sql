-- State changes. Each function checks who is calling, then changes rows that
-- clients cannot write directly. Errors carry a HINT with a stable code the
-- apps can switch on (e.g. 'seats_unavailable').

-- ── Bookings ────────────────────────────────────────────────────────────────

-- Reserve seats for a party and create a held booking. Seats are taken with one
-- conditional UPDATE, so two hikers racing for the last seat can't both win.
-- p_participants: [{ full_name, birthdate, phone?, emergency_contact_name,
--                    emergency_contact_phone, is_booker? }, ...]
create function public.hold_seats(p_expedition_id uuid, p_participants jsonb, p_consent boolean)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_cfg public.app_config;
  v_seats integer;
  v_exp public.expeditions;
  v_booking public.bookings;
  v_p jsonb;
begin
  if v_user is null then
    raise exception 'Sign in to book' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;
  if p_consent is not true then
    raise exception 'Consent is required to book' using errcode = 'invalid_parameter_value', hint = 'consent_required';
  end if;
  if p_participants is null or jsonb_typeof(p_participants) <> 'array' then
    raise exception 'Participants must be a list' using errcode = 'invalid_parameter_value', hint = 'invalid_participants';
  end if;

  select * into v_cfg from public.app_config;
  v_seats := jsonb_array_length(p_participants);
  if v_seats < 1 or v_seats > v_cfg.max_party_size then
    raise exception 'A booking holds 1 to % people', v_cfg.max_party_size
      using errcode = 'invalid_parameter_value', hint = 'invalid_party_size';
  end if;

  update public.expeditions e
     set seats_taken = e.seats_taken + v_seats
   where e.id = p_expedition_id
     and e.status = 'published'
     and e.start_date > public.manila_today()
     and e.seats_taken + v_seats <= e.capacity
     and public.operator_is_verified(e.operator_id)
  returning * into v_exp;

  if not found then
    if not exists (
      select 1 from public.expeditions e
      where e.id = p_expedition_id and e.status = 'published' and e.start_date > public.manila_today()
        and public.operator_is_verified(e.operator_id)
    ) then
      raise exception 'This trip is not open for booking' using errcode = 'no_data_found', hint = 'not_bookable';
    end if;
    raise exception 'Not enough seats left' using errcode = 'check_violation', hint = 'seats_unavailable';
  end if;

  insert into public.bookings (expedition_id, booker_id, seats, total_php, status, hold_expires_at, consent_at)
  values (
    p_expedition_id, v_user, v_seats, v_exp.price_php * v_seats, 'held',
    now() + make_interval(mins => v_cfg.hold_minutes), now()
  )
  returning * into v_booking;

  for v_p in select value from jsonb_array_elements(p_participants) loop
    insert into public.participants (
      booking_id, full_name, birthdate, phone, emergency_contact_name, emergency_contact_phone, is_booker
    ) values (
      v_booking.id,
      v_p ->> 'full_name',
      (v_p ->> 'birthdate')::date,
      nullif(v_p ->> 'phone', ''),
      v_p ->> 'emergency_contact_name',
      v_p ->> 'emergency_contact_phone',
      coalesce((v_p ->> 'is_booker')::boolean, false)
    );
  end loop;

  return v_booking;
end;
$$;

-- Release seats from holds that weren't paid in time. Runs every minute (pg_cron).
create function public.expire_holds()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  with expired as (
    update public.bookings b
       set status = 'expired', hold_expires_at = null
     where b.status = 'held' and b.hold_expires_at < now()
    returning b.expedition_id, b.seats
  ), released as (
    select expedition_id, sum(seats)::integer as seats from expired group by expedition_id
  ), freed as (
    update public.expeditions e
       set seats_taken = e.seats_taken - r.seats
      from released r
     where e.id = r.expedition_id
    returning e.id
  )
  select count(*) into v_count from expired;
  return v_count;
end;
$$;

-- Record a successful payment and confirm the booking. Called only by trusted
-- server code (payment webhooks, mock_pay). Idempotent per provider reference.
create function public.confirm_booking_payment(
  p_booking_id uuid, p_provider text, p_provider_ref text, p_amount_php numeric
)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found' using errcode = 'no_data_found', hint = 'booking_not_found';
  end if;

  if exists (
    select 1 from public.payments
    where provider = p_provider and provider_ref = p_provider_ref and status = 'succeeded'
  ) then
    return v_b;
  end if;

  if p_amount_php <> v_b.total_php then
    raise exception 'Payment amount does not match the booking total'
      using errcode = 'invalid_parameter_value', hint = 'amount_mismatch';
  end if;

  if v_b.status = 'expired' then
    -- The hold lapsed before the payment landed: retake the seats if they're still free.
    update public.expeditions e
       set seats_taken = e.seats_taken + v_b.seats
     where e.id = v_b.expedition_id and e.status = 'published' and e.seats_taken + v_b.seats <= e.capacity;
    if not found then
      raise exception 'Seats were released before payment arrived; refund required'
        using errcode = 'check_violation', hint = 'refund_required';
    end if;
  elsif v_b.status <> 'held' then
    raise exception 'A % booking cannot be paid', v_b.status
      using errcode = 'invalid_parameter_value', hint = 'not_payable';
  end if;

  insert into public.payments (booking_id, provider, provider_ref, amount_php, status, paid_at)
  values (v_b.id, p_provider, p_provider_ref, p_amount_php, 'succeeded', now());

  update public.bookings
     set status = 'confirmed', confirmed_at = now(), hold_expires_at = null
   where id = v_b.id
  returning * into v_b;

  return v_b;
end;
$$;

-- v1 only: the booker "pays" instantly. Refuses to run once payments_mode is 'live'.
create function public.mock_pay(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
begin
  if (select payments_mode from public.app_config) <> 'mock' then
    raise exception 'Mock payments are disabled' using errcode = 'insufficient_privilege', hint = 'mock_disabled';
  end if;

  select * into v_b from public.bookings where id = p_booking_id;
  if not found or v_b.booker_id is distinct from auth.uid() then
    raise exception 'Booking not found' using errcode = 'no_data_found', hint = 'booking_not_found';
  end if;

  return public.confirm_booking_payment(
    p_booking_id, 'mock', 'mock_' || replace(gen_random_uuid()::text, '-', ''), v_b.total_php
  );
end;
$$;

-- Internal: cancel one booking, free its seats, and settle the refund.
-- No permission checks; callers check first.
create function public._cancel_booking(p_booking_id uuid, p_reason text)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
begin
  select * into v_b from public.bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found' using errcode = 'no_data_found', hint = 'booking_not_found';
  end if;
  if v_b.status not in ('held', 'confirmed') then
    raise exception 'A % booking cannot be cancelled', v_b.status
      using errcode = 'invalid_parameter_value', hint = 'not_cancellable';
  end if;

  update public.expeditions set seats_taken = seats_taken - v_b.seats where id = v_b.expedition_id;

  update public.bookings
     set status = 'cancelled', cancelled_at = now(), cancel_reason = p_reason, hold_expires_at = null
   where id = v_b.id
  returning * into v_b;

  -- Mock refunds settle at once. Live refunds settle when the provider's webhook arrives.
  if (select payments_mode from public.app_config) = 'mock' then
    update public.payments
       set status = 'refunded', refunded_at = now()
     where booking_id = v_b.id and status = 'succeeded';
    if found then
      update public.bookings set status = 'refunded' where id = v_b.id returning * into v_b;
    end if;
  end if;

  return v_b;
end;
$$;

-- The booker, the trip's operator staff, or an admin cancels a held or confirmed booking.
create function public.cancel_booking(p_booking_id uuid, p_reason text default null)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (public.owns_booking(p_booking_id) or public.can_manage_booking(p_booking_id)) then
    raise exception 'Booking not found' using errcode = 'no_data_found', hint = 'booking_not_found';
  end if;
  return public._cancel_booking(p_booking_id, left(p_reason, 500));
end;
$$;

-- Operator staff check a hiker in at the jump-off. Needs a cleared permit.
create function public.check_in_booking(p_booking_id uuid)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
  v_start date;
  v_stage public.permit_stage;
begin
  if not public.can_manage_booking(p_booking_id) then
    raise exception 'Booking not found' using errcode = 'no_data_found', hint = 'booking_not_found';
  end if;

  select * into v_b from public.bookings where id = p_booking_id for update;
  select e.start_date, pm.stage into v_start, v_stage
    from public.expeditions e join public.permits pm on pm.expedition_id = e.id
   where e.id = v_b.expedition_id;

  if v_b.status <> 'confirmed' then
    raise exception 'Only confirmed bookings can check in' using errcode = 'invalid_parameter_value', hint = 'not_confirmed';
  end if;
  if v_stage <> 'cleared' then
    raise exception 'The permit has not cleared yet' using errcode = 'invalid_parameter_value', hint = 'permit_not_cleared';
  end if;
  if public.manila_today() < v_start - 1 then
    raise exception 'Check-in opens the day before the trip' using errcode = 'invalid_parameter_value', hint = 'too_early';
  end if;

  update public.bookings set status = 'checked_in', checked_in_at = now()
   where id = p_booking_id
  returning * into v_b;
  return v_b;
end;
$$;

-- ── Expeditions ─────────────────────────────────────────────────────────────

-- Internal: cancel a trip and every active booking on it.
create function public._cancel_expedition(p_expedition_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  for v_id in
    select id from public.bookings
    where expedition_id = p_expedition_id and status in ('held', 'confirmed')
  loop
    perform public._cancel_booking(v_id, p_reason);
  end loop;
  update public.expeditions set status = 'cancelled' where id = p_expedition_id;
end;
$$;

create function public.cancel_expedition(p_expedition_id uuid, p_reason text)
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
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Give hikers a reason' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  perform public._cancel_expedition(p_expedition_id, left(p_reason, 500));
  select * into v_e from public.expeditions where id = p_expedition_id;
  return v_e;
end;
$$;

-- ── Permits ─────────────────────────────────────────────────────────────────

-- Move an expedition's permit one stage forward, or reject it.
--   lgu_pending  → pamb_pending   (p_ref = LGU endorsement number)
--   pamb_pending → guide_pending  (p_ref = PAMB permit number)
--   guide_pending → cleared       (p_guide_id required, from the same operator)
--   any pending  → rejected       (p_note required; cancels and refunds every booking)
create function public.advance_permit(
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
  v_ok boolean;
begin
  if not public.can_manage_expedition(p_expedition_id) then
    raise exception 'Expedition not found' using errcode = 'no_data_found', hint = 'expedition_not_found';
  end if;

  select * into v_pm from public.permits where expedition_id = p_expedition_id for update;
  select operator_id into v_operator from public.expeditions where id = p_expedition_id;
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

-- ── Clearances ──────────────────────────────────────────────────────────────

-- The booker attaches a medical certificate. The file must already be uploaded
-- to medical-files/<booking_id>/<participant_id>/...
create function public.submit_medical_clearance(p_participant_id uuid, p_file_path text)
returns public.clearances
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking uuid;
  v_c public.clearances;
begin
  select booking_id into v_booking from public.participants where id = p_participant_id;
  if v_booking is null or not public.owns_booking(v_booking) then
    raise exception 'Participant not found' using errcode = 'no_data_found', hint = 'participant_not_found';
  end if;
  if p_file_path is null or p_file_path not like v_booking::text || '/' || p_participant_id::text || '/%' then
    raise exception 'Upload the file to this participant''s folder first'
      using errcode = 'invalid_parameter_value', hint = 'invalid_file_path';
  end if;

  update public.clearances
     set status = 'submitted', file_path = p_file_path, reviewed_by = null, reviewed_at = null, note = null
   where participant_id = p_participant_id and kind = 'medical' and status in ('missing', 'submitted', 'rejected')
  returning * into v_c;
  if not found then
    raise exception 'This certificate was already verified' using errcode = 'invalid_parameter_value', hint = 'already_verified';
  end if;
  return v_c;
end;
$$;

-- Operator staff mark any clearance verified, rejected, or back to missing.
create function public.review_clearance(
  p_clearance_id uuid, p_status public.clearance_status, p_note text default null
)
returns public.clearances
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_booking uuid;
  v_c public.clearances;
begin
  select p.booking_id into v_booking
    from public.clearances c join public.participants p on p.id = c.participant_id
   where c.id = p_clearance_id;
  if v_booking is null or not public.can_manage_booking(v_booking) then
    raise exception 'Clearance not found' using errcode = 'no_data_found', hint = 'clearance_not_found';
  end if;
  if p_status = 'submitted' then
    raise exception 'Only hikers submit clearances' using errcode = 'invalid_parameter_value', hint = 'invalid_status';
  end if;

  update public.clearances
     set status = p_status, note = left(p_note, 500), reviewed_by = auth.uid(), reviewed_at = now()
   where id = p_clearance_id
  returning * into v_c;
  return v_c;
end;
$$;

-- ── Admin ───────────────────────────────────────────────────────────────────

create function public.verify_operator(
  p_operator_id uuid, p_status public.operator_verification, p_note text default null
)
returns public.operators
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_o public.operators;
  v_before public.operator_verification;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;

  select verification_status into v_before from public.operators where id = p_operator_id for update;
  if not found then
    raise exception 'Operator not found' using errcode = 'no_data_found', hint = 'operator_not_found';
  end if;

  update public.operators set
    verification_status = p_status,
    verified_at = case when p_status = 'verified' then now() else null end,
    verified_by = case when p_status = 'verified' then auth.uid() else null end
  where id = p_operator_id
  returning * into v_o;

  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values (auth.uid(), 'operator.verification', 'operators', p_operator_id,
          jsonb_build_object('from', v_before, 'to', p_status, 'note', left(p_note, 500)));

  return v_o;
end;
$$;

-- ── Execute privileges ──────────────────────────────────────────────────────
-- New functions are executable by PUBLIC by default; narrow each one.

revoke execute on function
  public.hold_seats(uuid, jsonb, boolean),
  public.expire_holds(),
  public.confirm_booking_payment(uuid, text, text, numeric),
  public.mock_pay(uuid),
  public._cancel_booking(uuid, text),
  public.cancel_booking(uuid, text),
  public.check_in_booking(uuid),
  public._cancel_expedition(uuid, text),
  public.cancel_expedition(uuid, text),
  public.advance_permit(uuid, public.permit_stage, text, uuid, text),
  public.submit_medical_clearance(uuid, text),
  public.review_clearance(uuid, public.clearance_status, text),
  public.verify_operator(uuid, public.operator_verification, text)
from public, anon, authenticated;

grant execute on function
  public.hold_seats(uuid, jsonb, boolean),
  public.mock_pay(uuid),
  public.cancel_booking(uuid, text),
  public.check_in_booking(uuid),
  public.cancel_expedition(uuid, text),
  public.advance_permit(uuid, public.permit_stage, text, uuid, text),
  public.submit_medical_clearance(uuid, text),
  public.review_clearance(uuid, public.clearance_status, text),
  public.verify_operator(uuid, public.operator_verification, text)
to authenticated;

grant execute on function
  public.expire_holds(),
  public.confirm_booking_payment(uuid, text, text, numeric)
to service_role;
