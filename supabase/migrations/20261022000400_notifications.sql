-- Notifications. Database triggers write one whenever something happens that someone
-- should hear about: a booking paid, cancelled, or run out; a permit moving; a medical
-- certificate uploaded or reviewed; a trip ending; an operator verified; a teammate
-- joining. The web app shows them live (Realtime). The send-notification-emails Edge
-- Function also emails them through Resend once RESEND_API_KEY is set, to everyone who
-- hasn't turned email off.

alter table public.profiles add column email_notifications boolean not null default true;
grant update (email_notifications) on public.profiles to authenticated;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- Mirrored in packages/schemas/src/constants.ts (NOTIFICATION_KINDS).
  kind text not null check (kind in (
    'booking_confirmed', 'booking_expired', 'booking_cancelled', 'permit_updated',
    'clearance_reviewed', 'trip_completed', 'review_replied',
    'booking_paid', 'booking_cancelled_by_hiker', 'clearance_submitted', 'review_posted',
    'member_joined', 'operator_verification', 'operator_registered'
  )),
  title text not null check (char_length(title) <= 160),
  body text check (char_length(body) <= 600),
  -- A path inside the web app, like /bookings/<id>.
  link text check (link is null or (starts_with(link, '/') and not starts_with(link, '//'))),
  read_at timestamptz,
  email_status text not null default 'pending'
    check (email_status in ('pending', 'sending', 'sent', 'skipped', 'failed')),
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_email_idx on public.notifications (created_at)
  where email_status in ('pending', 'sending');

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
create policy "Users read their own notifications" on public.notifications
  for select to authenticated using (user_id = (select auth.uid()));

-- The bell updates the moment a notification lands. RLS applies to every subscriber.
alter publication supabase_realtime add table public.notifications;

-- ── Writing notifications ───────────────────────────────────────────────────

-- One notification. Skips the person who caused it, so staff don't hear about their own
-- clicks; receipts (a booking confirmation) pass p_skip_actor = false.
create function public.notify(
  p_user uuid, p_kind text, p_title text, p_body text, p_link text, p_skip_actor boolean default true
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user is null or (p_skip_actor and p_user = (select auth.uid())) then
    return;
  end if;
  insert into public.notifications (user_id, kind, title, body, link, email_status)
  select p_user, p_kind, left(p_title, 160), left(p_body, 600), p_link,
         case when p.email_notifications then 'pending' else 'skipped' end
    from public.profiles p
   where p.id = p_user;
end;
$$;

-- The same notification for an operator's whole team, or just its owners.
create function public.notify_operator(
  p_operator uuid, p_kind text, p_title text, p_body text, p_link text, p_owners_only boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  for v_user in
    select m.user_id from public.operator_members m
     where m.operator_id = p_operator and (not p_owners_only or m.role = 'owner')
  loop
    perform public.notify(v_user, p_kind, p_title, p_body, p_link);
  end loop;
end;
$$;

-- Bookings: paid, run out, cancelled, and completed.
create function public.notify_booking_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_trip record;
  v_when text;
  v_seats text := new.seats || case when new.seats = 1 then ' seat' else ' seats' end;
  v_link text := '/bookings/' || new.id;
begin
  if new.status is not distinct from old.status then
    return null;
  end if;
  select e.id, e.title, e.start_date, e.operator_id, t.name as trail, o.name as operator
    into v_trip
    from public.expeditions e
    join public.trails t on t.id = e.trail_id
    join public.operators o on o.id = e.operator_id
   where e.id = new.expedition_id;
  v_when := to_char(v_trip.start_date, 'Mon FMDD, YYYY');

  -- A payment can land just after the hold ran out; it confirms the booking all the same.
  if old.status in ('held', 'expired') and new.status = 'confirmed' then
    perform public.notify(new.booker_id, 'booking_confirmed', 'Booking confirmed: ' || v_trip.title,
      format('%s on %s, reference %s. Upload each hiker''s medical certificate from your booking.',
             v_seats, v_when, new.reference),
      v_link, false);
    perform public.notify_operator(v_trip.operator_id, 'booking_paid', 'New paid booking: ' || v_trip.title,
      format('%s for %s (%s).', v_seats, v_when, new.reference),
      '/operator/expeditions/' || v_trip.id || '#manifest');

  elsif old.status = 'held' and new.status = 'expired' then
    perform public.notify(new.booker_id, 'booking_expired', 'Your hold ran out: ' || v_trip.title,
      'The seats went back on sale. Book again if there are still seats left.', v_link);

  elsif old.status in ('held', 'confirmed') and new.status in ('cancelled', 'refunded') then
    if new.booker_id = (select auth.uid()) then
      perform public.notify_operator(v_trip.operator_id, 'booking_cancelled_by_hiker',
        'Booking cancelled: ' || v_trip.title,
        format('A hiker cancelled %s for %s (%s). The seats are back on sale.', v_seats, v_when, new.reference),
        '/operator/expeditions/' || v_trip.id || '#manifest');
    else
      perform public.notify(new.booker_id, 'booking_cancelled', 'Booking cancelled: ' || v_trip.title,
        coalesce(new.cancel_reason, 'The trip was cancelled.')
          || case when old.status = 'confirmed' then ' Your payment is refunded in full.' else '' end,
        v_link);
    end if;

  elsif old.status in ('confirmed', 'checked_in') and new.status = 'completed' then
    perform public.notify(new.booker_id, 'trip_completed', 'How was ' || v_trip.trail || '?',
      format('Leave a review for %s to help other hikers choose.', v_trip.operator), v_link);
  end if;
  return null;
end;
$$;

create trigger bookings_notify after update of status on public.bookings
  for each row execute function public.notify_booking_change();

-- Permits: tell every booker with a paid booking each time the permit moves forward. A
-- rejection cancels the bookings, and that notice carries the reason.
create function public.notify_permit_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_booking record;
  v_trip text;
begin
  if new.stage is not distinct from old.stage or new.stage not in ('pamb_pending', 'guide_pending', 'cleared') then
    return null;
  end if;
  select e.title into v_trip from public.expeditions e where e.id = new.expedition_id;
  v_title := case new.stage
    when 'pamb_pending' then 'LGU endorsed your trip'
    when 'guide_pending' then 'PAMB approved your trip''s permit'
    else 'You''re cleared to climb'
  end;
  for v_booking in
    select distinct on (b.booker_id) b.id, b.booker_id
      from public.bookings b
     where b.expedition_id = new.expedition_id and b.status in ('confirmed', 'checked_in')
     order by b.booker_id, b.created_at
  loop
    perform public.notify(v_booking.booker_id, 'permit_updated', v_title,
      v_trip || case new.stage
        when 'pamb_pending' then ': next is the Protected Area Management Board permit.'
        when 'guide_pending' then ': next, the operator assigns an accredited guide.'
        else ': every permit is in place and a guide is assigned.'
      end,
      '/bookings/' || v_booking.id);
  end loop;
  return null;
end;
$$;

create trigger permits_notify after update of stage on public.permits
  for each row execute function public.notify_permit_change();

-- Medical certificates: uploaded (tell the operator) and reviewed (tell the booker).
-- Operators' notices leave out the hiker's name.
create function public.notify_clearance_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v record;
begin
  if new.kind <> 'medical' or new.status is not distinct from old.status then
    return null;
  end if;
  select p.full_name, b.id as booking_id, b.booker_id, e.id as expedition_id, e.title, e.operator_id
    into v
    from public.participants p
    join public.bookings b on b.id = p.booking_id
    join public.expeditions e on e.id = b.expedition_id
   where p.id = new.participant_id;

  if new.status = 'submitted' then
    perform public.notify_operator(v.operator_id, 'clearance_submitted', 'Medical certificate to review',
      'A hiker on ' || v.title || ' uploaded a fit-to-climb certificate.',
      '/operator/expeditions/' || v.expedition_id || '#manifest');
  elsif old.status = 'submitted' and new.status in ('verified', 'rejected') then
    perform public.notify(v.booker_id, 'clearance_reviewed',
      case new.status
        when 'verified' then v.full_name || '''s medical certificate is verified'
        else v.full_name || '''s medical certificate needs a new upload'
      end,
      case new.status
        when 'verified' then v.title || ': one less thing to sort out before the climb.'
        else coalesce(new.note || ' ', '') || 'Upload a new certificate from your booking.'
      end,
      '/bookings/' || v.booking_id);
  end if;
  return null;
end;
$$;

create trigger clearances_notify after update of status on public.clearances
  for each row execute function public.notify_clearance_change();

-- Operators: a new registration (tell admins) and a verification decision (tell owners).
create function public.notify_operator_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid;
begin
  if tg_op = 'INSERT' then
    -- Seeds run without a signed-in user; only registrations from the app are news.
    if (select auth.uid()) is null then
      return null;
    end if;
    for v_admin in select p.id from public.profiles p where p.is_admin loop
      perform public.notify(v_admin, 'operator_registered', 'New operator to verify: ' || new.name,
        'Check their registration documents before verifying.', '/admin/operators');
    end loop;
  elsif new.verification_status is distinct from old.verification_status then
    perform public.notify_operator(new.id, 'operator_verification',
      case new.verification_status
        when 'verified' then 'AkyatPH verified ' || new.name
        when 'rejected' then new.name || ' wasn''t approved'
        when 'suspended' then new.name || ' is suspended'
        else new.name || ' is back in review'
      end,
      case new.verification_status
        when 'verified' then 'You can publish trips now.'
        when 'rejected' then 'Check your document numbers and uploads in Settings.'
        when 'suspended' then 'Your trips can''t be published for now.'
        else 'AkyatPH is checking your documents again.'
      end,
      case when new.verification_status = 'verified' then '/operator/expeditions' else '/operator/settings' end,
      true);
  end if;
  return null;
end;
$$;

create trigger operators_notify after insert or update of verification_status on public.operators
  for each row execute function public.notify_operator_change();

-- Teams: tell the owners when someone joins. The registrant becoming the first owner
-- isn't news to anyone.
create function public.notify_member_joined()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_operator text;
begin
  if not exists (
    select 1 from public.operator_members m
     where m.operator_id = new.operator_id and m.user_id <> new.user_id
  ) then
    return null;
  end if;
  select nullif(p.full_name, '') into v_name from public.profiles p where p.id = new.user_id;
  select o.name into v_operator from public.operators o where o.id = new.operator_id;
  perform public.notify_operator(new.operator_id, 'member_joined',
    coalesce(v_name, 'Someone') || ' joined ' || v_operator,
    'They''re ' || case new.role when 'owner' then 'an owner' else 'staff' end || ' now.',
    '/operator/team', true);
  return null;
end;
$$;

create trigger operator_members_notify after insert on public.operator_members
  for each row execute function public.notify_member_joined();

-- ── Reading them ────────────────────────────────────────────────────────────

-- Marks the caller's notifications read: the ones given, or all of them.
create function public.mark_notifications_read(p_ids uuid[] default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.notifications
     set read_at = now()
   where user_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ── The email queue ─────────────────────────────────────────────────────────

-- The Edge Function claims a batch to send, with each recipient's email address.
create function public.claim_notification_emails(p_limit integer default 50)
returns table (id uuid, email text, full_name text, title text, body text, link text)
language sql
security definer
set search_path = ''
as $$
  with claimed as (
    update public.notifications n
       set email_status = 'sending'
     where n.id in (
       select q.id from public.notifications q
        where q.email_status = 'pending'
        order by q.created_at
        limit p_limit
        for update skip locked
     )
    returning n.id, n.user_id, n.title, n.body, n.link
  )
  select c.id, u.email::text, p.full_name, c.title, c.body, c.link
    from claimed c
    join auth.users u on u.id = c.user_id
    join public.profiles p on p.id = c.user_id;
$$;

-- And reports back how each one went.
create function public.finish_notification_emails(
  p_sent uuid[], p_failed uuid[] default '{}', p_skipped uuid[] default '{}'
)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set email_status = 'sent', emailed_at = now() where id = any (p_sent);
  update public.notifications set email_status = 'failed' where id = any (p_failed);
  update public.notifications set email_status = 'skipped' where id = any (p_skipped);
$$;

-- pg_cron runs this every minute. It only calls the Edge Function when an email is
-- waiting and the function's URL and the project key are in Vault:
--
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-notification-emails', 'notification_emails_url');
--
-- (service_role_key is the same secret the medical file purge uses.)
create function public.request_notification_emails()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  -- Emails that waited an hour (email not set up, or the function down) are dropped: a
  -- late "you're cleared to climb" helps nobody, and the app still shows it.
  update public.notifications
     set email_status = 'skipped'
   where email_status in ('pending', 'sending') and created_at < now() - interval '1 hour';

  if not exists (select 1 from public.notifications where email_status = 'pending') then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'notification_emails_url';
  select decrypted_secret into v_key from vault.decrypted_secrets where name = 'service_role_key';
  if v_url is null or v_key is null then
    return null;
  end if;

  return net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
end;
$$;

select cron.schedule('send-notification-emails', '* * * * *', $$select public.request_notification_emails()$$);

-- ── Execute privileges ──────────────────────────────────────────────────────

revoke execute on function
  public.notify(uuid, text, text, text, text, boolean),
  public.notify_operator(uuid, text, text, text, text, boolean),
  public.notify_booking_change(),
  public.notify_permit_change(),
  public.notify_clearance_change(),
  public.notify_operator_change(),
  public.notify_member_joined(),
  public.mark_notifications_read(uuid[]),
  public.claim_notification_emails(integer),
  public.finish_notification_emails(uuid[], uuid[], uuid[]),
  public.request_notification_emails()
from public, anon, authenticated;

grant execute on function public.mark_notifications_read(uuid[]) to authenticated;
grant execute on function
  public.claim_notification_emails(integer),
  public.finish_notification_emails(uuid[], uuid[], uuid[])
to service_role;
