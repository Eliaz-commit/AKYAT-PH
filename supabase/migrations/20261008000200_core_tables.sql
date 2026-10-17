-- Core tables. Access rules live in the next migration; every table here gets RLS there.

-- One-row runtime settings. payments_mode gates the mock payment RPC.
create table public.app_config (
  id boolean primary key default true check (id),
  payments_mode text not null default 'mock' check (payments_mode in ('mock', 'live')),
  hold_minutes integer not null default 15 check (hold_minutes between 5 and 60),
  max_party_size integer not null default 10 check (max_party_size between 1 and 20),
  medical_retention_days integer not null default 30 check (medical_retention_days >= 1)
);
insert into public.app_config default values;

-- ── Identity ────────────────────────────────────────────────────────────────

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 120),
  phone text,
  emergency_contact_name text,
  emergency_contact_phone text,
  is_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- Every new auth user gets a profile.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.operators (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  contact_email text,
  contact_phone text,
  dot_accreditation_no text,
  mayors_permit_no text,
  business_registration_no text,
  verification_status public.operator_verification not null default 'pending',
  verified_at timestamptz,
  verified_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger operators_updated_at before update on public.operators
  for each row execute function public.set_updated_at();

create table public.operator_members (
  operator_id uuid not null references public.operators (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.operator_member_role not null default 'staff',
  created_at timestamptz not null default now(),
  primary key (operator_id, user_id)
);
create index operator_members_user_idx on public.operator_members (user_id);

-- Whoever creates an operator becomes its owner.
create function public.handle_new_operator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.operator_members (operator_id, user_id, role)
    values (new.id, new.created_by, 'owner')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger on_operator_created after insert on public.operators
  for each row execute function public.handle_new_operator();

-- ── Catalog ─────────────────────────────────────────────────────────────────

create table public.trails (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  mountain text not null,
  region text not null,
  province text not null,
  municipality text,
  masl integer not null check (masl > 0),
  difficulty smallint not null check (difficulty between 1 and 9),
  trail_class text,
  typical_days smallint not null default 1 check (typical_days between 1 and 7),
  hours_to_summit text,
  summary text,
  status public.trail_status not null default 'open',
  summit extensions.geography(Point, 4326),
  route extensions.geography(LineString, 4326),
  -- [{ "km": 0, "m": 2400, "label": "Ranger station" }, ...]
  elevation_profile jsonb not null default '[]'::jsonb check (jsonb_typeof(elevation_profile) = 'array'),
  source_url text,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index trails_region_difficulty_idx on public.trails (region, difficulty);
create index trails_route_gix on public.trails using gist (route);

create trigger trails_updated_at before update on public.trails
  for each row execute function public.set_updated_at();

create table public.waypoints (
  id uuid primary key default gen_random_uuid(),
  trail_id uuid not null references public.trails (id) on delete cascade,
  kind public.waypoint_kind not null,
  name text not null,
  location extensions.geography(Point, 4326),
  elevation_m integer,
  km_from_start numeric(5, 1),
  sort_order smallint not null default 0
);
create index waypoints_trail_idx on public.waypoints (trail_id, sort_order);

-- ── Compliance: guides ──────────────────────────────────────────────────────

create table public.guides (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.operators (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  accreditation_no text,
  association text,
  phone text,
  user_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index guides_operator_idx on public.guides (operator_id);

-- ── Commerce: expeditions (the hub) ─────────────────────────────────────────

create table public.expeditions (
  id uuid primary key default gen_random_uuid(),
  trail_id uuid not null references public.trails (id) on delete restrict,
  operator_id uuid not null references public.operators (id) on delete restrict,
  title text not null check (char_length(title) between 3 and 140),
  start_date date not null,
  end_date date not null,
  capacity integer not null check (capacity between 1 and 200),
  min_participants integer not null default 1,
  -- Only booking functions change this; clients have no UPDATE grant on it.
  seats_taken integer not null default 0,
  price_php numeric(10, 2) not null check (price_php >= 0),
  -- [{ "day": 1, "time": "04:00", "activity": "Arrive at ranger station" }, ...]
  itinerary jsonb not null default '[]'::jsonb check (jsonb_typeof(itinerary) = 'array'),
  inclusions text[] not null default '{}',
  meeting_point text,
  meeting_at timestamptz,
  status public.expedition_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint expeditions_dates_ck check (end_date >= start_date),
  constraint expeditions_min_ck check (min_participants between 1 and capacity),
  constraint expeditions_seats_ck check (seats_taken between 0 and capacity)
);
create index expeditions_operator_idx on public.expeditions (operator_id, start_date);
create index expeditions_trail_published_idx on public.expeditions (trail_id, start_date)
  where status = 'published';

create function public.expeditions_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' and old.status is distinct from 'published' then
    new.published_at := now();
  end if;
  if old.status = 'published' and new.status = 'draft' and old.seats_taken > 0 then
    raise exception 'Cannot unpublish an expedition that has bookings'
      using errcode = 'check_violation', hint = 'cancel_expedition';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger expeditions_before_update before update on public.expeditions
  for each row execute function public.expeditions_before_update();

create function public.expeditions_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'published' then
    new.published_at := now();
  end if;
  return new;
end;
$$;

create trigger expeditions_before_insert before insert on public.expeditions
  for each row execute function public.expeditions_before_insert();

-- ── Compliance: permits (one per expedition) ────────────────────────────────

create table public.permits (
  id uuid primary key default gen_random_uuid(),
  expedition_id uuid not null unique references public.expeditions (id) on delete cascade,
  stage public.permit_stage not null default 'lgu_pending',
  lgu_ref text,
  pamb_ref text,
  guide_id uuid references public.guides (id) on delete set null,
  rejected_reason text,
  cleared_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger permits_updated_at before update on public.permits
  for each row execute function public.set_updated_at();

create table public.permit_events (
  id bigint generated always as identity primary key,
  permit_id uuid not null references public.permits (id) on delete cascade,
  from_stage public.permit_stage,
  to_stage public.permit_stage not null,
  actor_id uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index permit_events_permit_idx on public.permit_events (permit_id, created_at);

-- Every expedition starts with a permit at the LGU stage.
create function public.handle_new_expedition()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_permit_id uuid;
begin
  insert into public.permits (expedition_id) values (new.id) returning id into v_permit_id;
  insert into public.permit_events (permit_id, from_stage, to_stage, actor_id, note)
  values (v_permit_id, null, 'lgu_pending', auth.uid(), 'Permit opened');
  return new;
end;
$$;

create trigger on_expedition_created after insert on public.expeditions
  for each row execute function public.handle_new_expedition();

-- ── Commerce: bookings, participants, payments ──────────────────────────────

create function public.new_booking_reference()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'AKY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
$$;

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique default public.new_booking_reference(),
  expedition_id uuid not null references public.expeditions (id) on delete restrict,
  booker_id uuid not null references public.profiles (id) on delete restrict,
  seats integer not null check (seats between 1 and 20),
  total_php numeric(10, 2) not null check (total_php >= 0),
  status public.booking_status not null default 'held',
  hold_expires_at timestamptz,
  -- Data Privacy Act: when the booker consented to processing for this trip.
  consent_at timestamptz not null,
  confirmed_at timestamptz,
  checked_in_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index bookings_expedition_idx on public.bookings (expedition_id, status);
create index bookings_booker_idx on public.bookings (booker_id, created_at desc);
create index bookings_hold_expiry_idx on public.bookings (hold_expires_at) where status = 'held';

create trigger bookings_updated_at before update on public.bookings
  for each row execute function public.set_updated_at();

-- Sensitive personal information under RA 10173.
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 120),
  birthdate date not null,
  phone text,
  emergency_contact_name text not null,
  emergency_contact_phone text not null,
  is_booker boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index participants_booking_idx on public.participants (booking_id);

create trigger participants_updated_at before update on public.participants
  for each row execute function public.set_updated_at();

-- Per-hiker permit checklist: medical certificate, orientation, fees.
create table public.clearances (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references public.participants (id) on delete cascade,
  kind public.clearance_kind not null,
  status public.clearance_status not null default 'missing',
  -- Medical only: object path in the private medical-files bucket.
  file_path text,
  note text,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (participant_id, kind),
  constraint clearances_file_ck check (file_path is null or kind = 'medical')
);

create trigger clearances_updated_at before update on public.clearances
  for each row execute function public.set_updated_at();

create function public.handle_new_participant()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.clearances (participant_id, kind)
  select new.id, k from unnest(enum_range(null::public.clearance_kind)) as k;
  return new;
end;
$$;

create trigger on_participant_created after insert on public.participants
  for each row execute function public.handle_new_participant();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings (id) on delete restrict,
  provider text not null check (provider in ('mock', 'paymongo')),
  provider_ref text not null,
  amount_php numeric(10, 2) not null check (amount_php >= 0),
  status public.payment_status not null default 'pending',
  paid_at timestamptz,
  refunded_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider, provider_ref)
);
create index payments_booking_idx on public.payments (booking_id);

-- ── Audit ───────────────────────────────────────────────────────────────────

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  subject_table text not null,
  subject_id uuid,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_subject_idx on public.audit_log (subject_table, subject_id);
