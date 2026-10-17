-- Extensions and enum types for AkyatPH v1.
-- Enum values are mirrored in packages/schemas/src/constants.ts.

create extension if not exists postgis with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create type public.operator_verification as enum ('pending', 'verified', 'rejected', 'suspended');
create type public.operator_member_role as enum ('owner', 'staff');
create type public.trail_status as enum ('open', 'restricted', 'closed');
create type public.waypoint_kind as enum ('jump_off', 'ranger_station', 'camp', 'water', 'summit', 'viewpoint');
create type public.expedition_status as enum ('draft', 'published', 'cancelled', 'completed');
create type public.booking_status as enum (
  'held', 'confirmed', 'checked_in', 'completed', 'expired', 'cancelled', 'refunded'
);
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded');
create type public.permit_stage as enum ('lgu_pending', 'pamb_pending', 'guide_pending', 'cleared', 'rejected');
create type public.clearance_kind as enum ('medical', 'orientation', 'fees');
create type public.clearance_status as enum ('missing', 'submitted', 'verified', 'rejected');

-- Shared trigger: keep updated_at current.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Trips run on Philippine time; "today" means today in Manila, not UTC.
create function public.manila_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Manila')::date;
$$;
