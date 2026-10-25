-- Operator analytics: for each trip, how it sold, who showed up, and how hikers rated it.
-- The web dashboard adds these up into totals, months, and trails. Everyone on the
-- operator's team can read them; the overview already shows staff the month's bookings.

-- One row per trip that went on sale (drafts never sold anything), newest first. Trips
-- are picked by start date: p_from and p_to are inclusive, and null means no limit.
-- Paid bookings are confirmed, checked in, or completed. Hidden reviews don't count.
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
        count(*) filter (where b.status = 'expired')::integer as expired_holds
        from public.bookings b
       where b.expedition_id = e.id
    ) s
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
