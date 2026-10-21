-- Reviews. Once a trip is completed, its booker can rate it from 1 to 5 and say how it
-- went: one review per booking, which they can edit. Reviews show on the trail's page and
-- count toward the operator's rating. The operator can reply, and admins can hide abuse.

create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null unique references public.bookings (id) on delete cascade,
  expedition_id uuid not null references public.expeditions (id) on delete cascade,
  trail_id uuid not null references public.trails (id) on delete cascade,
  operator_id uuid not null references public.operators (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  -- Shown publicly in place of the private profile: first name and last initial.
  author_name text not null check (char_length(author_name) between 1 and 60),
  rating smallint not null check (rating between 1 and 5),
  body text check (char_length(body) <= 2000),
  operator_reply text check (char_length(operator_reply) <= 1000),
  replied_at timestamptz,
  replied_by uuid references public.profiles (id) on delete set null,
  hidden_at timestamptz,
  hidden_reason text check (char_length(hidden_reason) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_trail_idx on public.reviews (trail_id, created_at desc);
create index reviews_operator_idx on public.reviews (operator_id, created_at desc);

create trigger reviews_updated_at before update on public.reviews
  for each row execute function public.set_updated_at();

alter table public.reviews enable row level security;
revoke all on public.reviews from anon, authenticated;
grant select on public.reviews to anon, authenticated;

create policy "Visible reviews are public; authors, operators, and admins see hidden ones" on public.reviews
  for select to anon, authenticated
  using (
    hidden_at is null
    or author_id = (select auth.uid())
    or public.is_operator_member(operator_id)
    or public.is_admin()
  );

-- "Bea Ramirez" → "Bea R.", so reviews don't publish anyone's full name.
create function public.review_author_name(p_full_name text)
returns text
language sql
immutable
set search_path = ''
as $$
  with words as (select regexp_split_to_array(trim(coalesce(p_full_name, '')), '\s+') as w)
  select case
    when trim(coalesce(p_full_name, '')) = '' then 'A hiker'
    when array_length(w, 1) = 1 then left(w[1], 60)
    else left(w[1], 50) || ' ' || upper(left(w[array_length(w, 1)], 1)) || '.'
  end
  from words;
$$;

-- The booker reviews a completed trip, or edits their review.
create function public.submit_review(p_booking_id uuid, p_rating integer, p_body text default null)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
  v_e public.expeditions;
  v_name text;
  v_r public.reviews;
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found or v_b.booker_id is distinct from (select auth.uid()) then
    raise exception 'Booking not found' using errcode = 'no_data_found', hint = 'booking_not_found';
  end if;
  if v_b.status <> 'completed' then
    raise exception 'A trip can be reviewed once it''s over'
      using errcode = 'invalid_parameter_value', hint = 'not_reviewable';
  end if;
  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Rate the trip from 1 to 5' using errcode = 'invalid_parameter_value', hint = 'invalid_rating';
  end if;

  select * into v_e from public.expeditions where id = v_b.expedition_id;
  select public.review_author_name(p.full_name) into v_name from public.profiles p where p.id = v_b.booker_id;

  insert into public.reviews (booking_id, expedition_id, trail_id, operator_id, author_id, author_name, rating, body)
  values (v_b.id, v_e.id, v_e.trail_id, v_e.operator_id, v_b.booker_id, coalesce(v_name, 'A hiker'),
          p_rating, nullif(left(trim(p_body), 2000), ''))
  on conflict (booking_id) do update
    set rating = excluded.rating, body = excluded.body, author_name = excluded.author_name
  returning * into v_r;
  return v_r;
end;
$$;

-- Anyone on the operator's team replies, or clears the reply with an empty one.
create function public.reply_to_review(p_review_id uuid, p_reply text)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.reviews;
  v_reply text := nullif(left(trim(coalesce(p_reply, '')), 1000), '');
begin
  select * into v_r from public.reviews where id = p_review_id for update;
  if not found or not public.is_operator_member(v_r.operator_id) then
    raise exception 'Review not found' using errcode = 'no_data_found', hint = 'review_not_found';
  end if;
  update public.reviews
     set operator_reply = v_reply,
         replied_at = case when v_reply is null then null else now() end,
         replied_by = case when v_reply is null then null else (select auth.uid()) end
   where id = p_review_id
  returning * into v_r;
  return v_r;
end;
$$;

-- Admins hide a review (with a reason) or show it again. Both go in the audit log.
create function public.moderate_review(p_review_id uuid, p_hide boolean, p_reason text default null)
returns public.reviews
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_r public.reviews;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;
  if p_hide and coalesce(trim(p_reason), '') = '' then
    raise exception 'Say why it''s hidden' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  update public.reviews
     set hidden_at = case when p_hide then now() else null end,
         hidden_reason = case when p_hide then left(trim(p_reason), 500) else null end
   where id = p_review_id
  returning * into v_r;
  if not found then
    raise exception 'Review not found' using errcode = 'no_data_found', hint = 'review_not_found';
  end if;
  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values ((select auth.uid()), case when p_hide then 'review.hidden' else 'review.shown' end, 'reviews',
          p_review_id, jsonb_build_object('rating', v_r.rating, 'reason', left(trim(p_reason), 500)));
  return v_r;
end;
$$;

-- A new review tells the operator's team; a reply tells the reviewer.
create function public.notify_review_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip text;
begin
  select e.title into v_trip from public.expeditions e where e.id = new.expedition_id;
  if tg_op = 'INSERT' then
    perform public.notify_operator(new.operator_id, 'review_posted',
      format('New %s-star review', new.rating), new.author_name || ' reviewed ' || v_trip || '.',
      '/operator/reviews');
  elsif new.operator_reply is not null and new.operator_reply is distinct from old.operator_reply then
    perform public.notify(new.author_id, 'review_replied', 'The operator replied to your review',
      v_trip || ': “' || left(new.operator_reply, 140) || '”', '/bookings/' || new.booking_id);
  end if;
  return null;
end;
$$;

create trigger reviews_notify after insert or update of operator_reply on public.reviews
  for each row execute function public.notify_review_change();

revoke execute on function
  public.review_author_name(text),
  public.submit_review(uuid, integer, text),
  public.reply_to_review(uuid, text),
  public.moderate_review(uuid, boolean, text),
  public.notify_review_change()
from public, anon, authenticated;

grant execute on function
  public.submit_review(uuid, integer, text),
  public.reply_to_review(uuid, text),
  public.moderate_review(uuid, boolean, text)
to authenticated;
