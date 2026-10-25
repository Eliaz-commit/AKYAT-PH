-- Guides in the mobile app (design doc: a guide sees the manifest of the trips they're
-- assigned to and checks hikers in, but can't edit bookings or payments).
--
-- A guide on an operator's list links their AkyatPH account with an 8-character code the
-- operator gives them. A code rather than a link: it can be read out or texted, and typing
-- it works in Expo Go, where app links don't open the app. Once linked, the trips whose
-- permit names them show in the app with the hiker list they need on the mountain: names,
-- ages, phones, emergency contacts, and clearance status, but no birthdates, files, or
-- payments. They check groups in at the jump-off under the same rules as staff. The list
-- closes 3 days after the trip.

alter table public.guides
  add column app_code text unique check (app_code ~ '^[A-HJKMNP-Z2-9]{8}$'),
  add column app_code_expires_at timestamptz,
  add column linked_at timestamptz,
  add constraint guides_app_code_ck check ((app_code is null) = (app_code_expires_at is null));

-- An account guides for an operator once.
create unique index guides_operator_user_idx on public.guides (operator_id, user_id)
  where user_id is not null;

-- Accounts are linked only by claiming a code, so nobody becomes a guide without saying yes.
revoke insert (user_id), update (user_id) on public.guides from authenticated;

create policy "Guides read their own guide records" on public.guides
  for select to authenticated using (user_id = (select auth.uid()));

-- ── Linking an account ──────────────────────────────────────────────────────

-- 8 characters from 31 that can't be mixed up when read aloud or typed: no 0, O, 1, I, or L.
create function public.new_guide_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(r.bytes, i) % 31, 1), '' order by i)
    from (select extensions.gen_random_bytes(8) as bytes) r,
         generate_series(0, 7) as i;
$$;

-- Anyone on the operator's team makes a code for one of its guides, valid for 7 days. A new
-- code replaces the last one.
create function public.create_guide_code(p_guide_id uuid)
returns public.guides
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_g public.guides;
begin
  select * into v_g from public.guides where id = p_guide_id for update;
  if not found or not (public.is_operator_member(v_g.operator_id) or public.is_admin()) then
    raise exception 'Guide not found' using errcode = 'no_data_found', hint = 'guide_not_found';
  end if;
  if v_g.user_id is not null then
    raise exception 'This guide already uses the app'
      using errcode = 'invalid_parameter_value', hint = 'guide_already_linked';
  end if;

  loop
    begin
      update public.guides
         set app_code = public.new_guide_code(), app_code_expires_at = now() + interval '7 days'
       where id = p_guide_id
      returning * into v_g;
      exit;
    exception when unique_violation then
      -- 31^8 codes make a clash all but impossible; draw again if one happens.
    end;
  end loop;
  return v_g;
end;
$$;

-- The signed-in user claims a code and becomes that guide. Spaces, dashes, and lowercase
-- are fine. Returns the guide record's id and the operator's name.
create function public.claim_guide_code(p_code text)
returns table (guide_id uuid, operator_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_g public.guides;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;

  select * into v_g from public.guides g where g.app_code = v_code for update;
  if not found then
    raise exception 'That code doesn''t match a guide'
      using errcode = 'no_data_found', hint = 'guide_code_invalid';
  end if;
  if v_g.app_code_expires_at < now() then
    raise exception 'That code has expired'
      using errcode = 'invalid_parameter_value', hint = 'guide_code_expired';
  end if;
  if exists (select 1 from public.guides g where g.operator_id = v_g.operator_id and g.user_id = v_user) then
    raise exception 'You already guide for this operator'
      using errcode = 'unique_violation', hint = 'guide_already_linked';
  end if;

  update public.guides g
     set user_id = v_user, linked_at = now(), app_code = null, app_code_expires_at = null
   where g.id = v_g.id;

  return query select v_g.id, o.name from public.operators o where o.id = v_g.operator_id;
end;
$$;

-- The operator's team takes app access away (or drops an unused code); the guide can also
-- step away from an operator themselves.
create function public.revoke_guide_access(p_guide_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_g public.guides;
begin
  select * into v_g from public.guides where id = p_guide_id for update;
  if not found
     or not (public.is_operator_member(v_g.operator_id) or public.is_admin()
             or v_g.user_id = (select auth.uid())) then
    raise exception 'Guide not found' using errcode = 'no_data_found', hint = 'guide_not_found';
  end if;
  update public.guides
     set user_id = null, linked_at = null, app_code = null, app_code_expires_at = null
   where id = p_guide_id;
end;
$$;

-- ── The guide's trips ───────────────────────────────────────────────────────

-- The signed-in user is the guide named on this trip's permit.
create function public.is_trip_guide(p_expedition_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
      from public.permits pm
      join public.guides g on g.id = pm.guide_id
     where pm.expedition_id = p_expedition_id and g.user_id = (select auth.uid())
  );
$$;

-- Trips whose permit names the signed-in user as the guide, with headcounts.
create function public.guide_trips()
returns table (
  expedition_id uuid,
  title text,
  start_date date,
  end_date date,
  status public.expedition_status,
  meeting_point text,
  meeting_at timestamptz,
  trail_name text,
  trail_slug text,
  trail_masl integer,
  operator_name text,
  permit_stage public.permit_stage,
  hikers integer,
  checked_in integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, e.start_date, e.end_date, e.status, e.meeting_point, e.meeting_at,
         t.name, t.slug, t.masl, o.name, pm.stage,
         coalesce(sum(b.seats) filter (where b.status in ('confirmed', 'checked_in', 'completed')), 0)::integer,
         coalesce(sum(b.seats) filter (where b.checked_in_at is not null), 0)::integer
    from public.guides g
    join public.permits pm on pm.guide_id = g.id
    join public.expeditions e on e.id = pm.expedition_id
    join public.trails t on t.id = e.trail_id
    join public.operators o on o.id = e.operator_id
    left join public.bookings b on b.expedition_id = e.id
   where g.user_id = (select auth.uid())
     and e.status in ('published', 'completed')
   group by e.id, t.id, o.id, pm.id
   order by e.start_date, e.title;
$$;

-- The hiker list of one of the guide's trips: paid bookings only, every hiker on them.
-- Closes 3 days after the trip ends; the operator keeps the full manifest.
create function public.guide_manifest(p_expedition_id uuid)
returns table (
  booking_id uuid,
  reference text,
  booking_status public.booking_status,
  seats integer,
  checked_in_at timestamptz,
  participant_id uuid,
  full_name text,
  age integer,
  phone text,
  emergency_contact_name text,
  emergency_contact_phone text,
  is_booker boolean,
  medical public.clearance_status,
  orientation public.clearance_status,
  fees public.clearance_status
)
language plpgsql
stable
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_start date;
  v_end date;
begin
  if not public.is_trip_guide(p_expedition_id) then
    raise exception 'Trip not found' using errcode = 'no_data_found', hint = 'expedition_not_found';
  end if;
  select e.start_date, e.end_date into v_start, v_end from public.expeditions e where e.id = p_expedition_id;
  if v_end < public.manila_today() - 3 then
    raise exception 'The hiker list closed 3 days after the trip'
      using errcode = 'invalid_parameter_value', hint = 'manifest_closed';
  end if;

  return query
    select b.id, b.reference, b.status, b.seats, b.checked_in_at,
           p.id, p.full_name, extract(year from age(v_start, p.birthdate))::integer,
           p.phone, p.emergency_contact_name, p.emergency_contact_phone, p.is_booker,
           (select c.status from public.clearances c where c.participant_id = p.id and c.kind = 'medical'),
           (select c.status from public.clearances c where c.participant_id = p.id and c.kind = 'orientation'),
           (select c.status from public.clearances c where c.participant_id = p.id and c.kind = 'fees')
      from public.bookings b
      join public.participants p on p.booking_id = b.id
     where b.expedition_id = p_expedition_id
       and b.status in ('confirmed', 'checked_in', 'completed')
     order by b.created_at, p.is_booker desc, p.created_at;
end;
$$;

-- Same rules as before, and the trip's guide may check groups in too.
create or replace function public.check_in_booking(p_booking_id uuid)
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
  if not (
    public.can_manage_booking(p_booking_id)
    or exists (
      select 1 from public.bookings b where b.id = p_booking_id and public.is_trip_guide(b.expedition_id)
    )
  ) then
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

-- ── Telling the guide ───────────────────────────────────────────────────────

-- Mirrored in packages/schemas/src/constants.ts (NOTIFICATION_KINDS).
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'booking_confirmed', 'booking_expired', 'booking_cancelled', 'permit_updated',
  'clearance_reviewed', 'trip_completed', 'review_replied',
  'booking_paid', 'booking_cancelled_by_hiker', 'clearance_submitted', 'review_posted',
  'member_joined', 'operator_verification', 'operator_registered',
  'payout_paid', 'guide_assigned'
));

-- A guide who uses the app hears when a trip's permit names them. The link opens their
-- profile in the app, where their trips are; the website has no guide pages.
create function public.notify_guide_assigned()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_trip record;
begin
  if new.guide_id is null or new.guide_id is not distinct from old.guide_id then
    return null;
  end if;
  select g.user_id into v_user from public.guides g where g.id = new.guide_id;
  if v_user is null then
    return null;
  end if;
  select e.title, e.start_date, t.name as trail, o.name as operator
    into v_trip
    from public.expeditions e
    join public.trails t on t.id = e.trail_id
    join public.operators o on o.id = e.operator_id
   where e.id = new.expedition_id;
  perform public.notify(v_user, 'guide_assigned',
    'You''re guiding ' || v_trip.trail || ' on ' || to_char(v_trip.start_date, 'Mon FMDD'),
    format('%s named you the guide for %s. The hiker list and check-in are in the AkyatPH app.',
           v_trip.operator, v_trip.title),
    '/account');
  return null;
end;
$$;

create trigger permits_notify_guide after update of guide_id on public.permits
  for each row execute function public.notify_guide_assigned();

-- ── Execute privileges ──────────────────────────────────────────────────────

revoke execute on function
  public.new_guide_code(),
  public.create_guide_code(uuid),
  public.claim_guide_code(text),
  public.revoke_guide_access(uuid),
  public.is_trip_guide(uuid),
  public.guide_trips(),
  public.guide_manifest(uuid),
  public.notify_guide_assigned()
from public, anon, authenticated;

grant execute on function
  public.create_guide_code(uuid),
  public.claim_guide_code(text),
  public.revoke_guide_access(uuid),
  public.guide_trips(),
  public.guide_manifest(uuid)
to authenticated;
