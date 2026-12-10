-- Operator analytics, part two: the counts behind three rates on the dashboard.
--   Hold expiry rate:        expired_holds / resolved_holds
--   Cancellation rate:       cancelled_after_paying / paid_ever
--   Requirement completion:  requirements_verified / requirements_total
-- A resolved hold is any booking no longer held (paid, expired, or cancelled). Paid-ever
-- bookings are those that were confirmed at some point, so a hold dropped before paying
-- isn't a cancellation. Requirements are the clearance items of the participants on paid
-- bookings (every participant gets one item of each kind).
-- The return type changes, so the function is dropped and made again.

drop function public.operator_trip_stats(uuid, date, date);

create function public.operator_trip_stats(
  p_operator_id uuid, p_from date default null, p_to date default null
)
returns table (
  expedition_id uuid,
  title text,
  trail_name text,
  trail_slug text,
  start_date date,
  end_date date,
  status public.expedition_status,
  capacity integer,
  price_php numeric,
  paid_bookings integer,
  paid_seats integer,
  checked_in_seats integer,
  gross_php numeric,
  cancelled_bookings integer,
  refunded_php numeric,
  expired_holds integer,
  resolved_holds integer,
  paid_ever integer,
  cancelled_after_paying integer,
  requirements_total integer,
  requirements_verified integer,
  review_count integer,
  avg_rating numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.title, t.name, t.slug, e.start_date, e.end_date, e.status, e.capacity, e.price_php,
         s.paid_bookings, s.paid_seats, s.checked_in_seats, s.gross_php,
         s.cancelled_bookings, s.refunded_php, s.expired_holds,
         s.resolved_holds, s.paid_ever, s.cancelled_after_paying,
         q.requirements_total, q.requirements_verified,
         r.review_count, r.avg_rating
    from public.expeditions e
    join public.trails t on t.id = e.trail_id
    cross join lateral (
      select
        count(*) filter (where b.status in ('confirmed', 'checked_in', 'completed'))::integer as paid_bookings,
        coalesce(sum(b.seats) filter (where b.status in ('confirmed', 'checked_in', 'completed')), 0)::integer as paid_seats,
        coalesce(sum(b.seats) filter (where b.checked_in_at is not null), 0)::integer as checked_in_seats,
        coalesce(sum(b.total_php) filter (where b.status in ('confirmed', 'checked_in', 'completed')), 0) as gross_php,
        count(*) filter (where b.status in ('cancelled', 'refunded'))::integer as cancelled_bookings,
        coalesce(sum(b.total_php) filter (where b.status = 'refunded'), 0) as refunded_php,
        count(*) filter (where b.status = 'expired')::integer as expired_holds,
        count(*) filter (where b.status <> 'held')::integer as resolved_holds,
        count(*) filter (where b.confirmed_at is not null)::integer as paid_ever,
        count(*) filter (where b.confirmed_at is not null and b.status in ('cancelled', 'refunded'))::integer
          as cancelled_after_paying
        from public.bookings b
       where b.expedition_id = e.id
    ) s
    cross join lateral (
      select count(c.id)::integer as requirements_total,
             count(c.id) filter (where c.status = 'verified')::integer as requirements_verified
        from public.bookings b
        join public.participants p on p.booking_id = b.id
        join public.clearances c on c.participant_id = p.id
       where b.expedition_id = e.id and b.status in ('confirmed', 'checked_in', 'completed')
    ) q
    cross join lateral (
      select count(*)::integer as review_count, round(avg(v.rating), 2) as avg_rating
        from public.reviews v
       where v.expedition_id = e.id and v.hidden_at is null
    ) r
   where e.operator_id = p_operator_id
     and (e.status in ('published', 'completed') or (e.status = 'cancelled' and e.published_at is not null))
     and (p_from is null or e.start_date >= p_from)
     and (p_to is null or e.start_date <= p_to)
     and (public.is_operator_member(p_operator_id) or public.is_admin())
   order by e.start_date desc, e.title;
$$;

revoke execute on function public.operator_trip_stats(uuid, date, date) from public, anon, authenticated;
grant execute on function public.operator_trip_stats(uuid, date, date) to authenticated;
