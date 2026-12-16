-- PayMongo payments (ADR 0004). Hikers pay on PayMongo's hosted checkout with GCash, Maya,
-- or a card; only PayMongo's webhook confirms a booking, never the app.
--
--   1. create-checkout (Edge Function) calls payable_booking() as the hiker, then opens a
--      PayMongo checkout session for the booking's total.
--   2. PayMongo calls paymongo-webhook when the hiker pays. It checks the signature and
--      calls record_paymongo_payment(), which confirms the booking through
--      confirm_booking_payment(), or keeps the money for a refund when the booking can't
--      take it (the hold ran out and the seats are gone, it was already paid, or the amount
--      is off).
--   3. Cancelling a booking marks its PayMongo payments for a refund. pg_cron asks
--      paymongo-refunds to send them while one waits; PayMongo's refund webhook settles them
--      through record_paymongo_refund().
--
-- payments_mode stays 'mock' until the PayMongo keys are set (README). mock_pay() works
-- only in 'mock', and create-checkout only in 'live'.

-- ── Refunds owed ────────────────────────────────────────────────────────────

alter table public.payments
  -- Set when this payment must go back to the hiker.
  add column refund_due_at timestamptz,
  -- PayMongo's refund id, once the refund was sent.
  add column refund_ref text,
  -- When paymongo-refunds last took it, so overlapping runs don't send it twice.
  add column refund_attempted_at timestamptz,
  -- PayMongo's error code when the refund can't go through; an admin refunds it by hand.
  add column refund_error text;

create index payments_refunds_waiting_idx on public.payments (refund_due_at)
  where provider = 'paymongo' and status = 'succeeded' and refund_due_at is not null
    and refund_ref is null and refund_error is null;

-- Hikers hear when a payment couldn't book their seats; admins hear when a refund fails.
-- Mirrored in packages/schemas/src/constants.ts (NOTIFICATION_KINDS).
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'booking_confirmed', 'booking_expired', 'booking_cancelled', 'permit_updated',
  'clearance_reviewed', 'trip_completed', 'review_replied',
  'booking_paid', 'booking_cancelled_by_hiker', 'clearance_submitted', 'review_posted',
  'member_joined', 'operator_verification', 'operator_registered',
  'payout_paid', 'guide_assigned',
  'new_follower', 'post_comment', 'group_request', 'group_approved', 'post_reported',
  'trip_overdue', 'trip_returned',
  'payment_refunded', 'refund_failed'
));

-- Same as before, except refunds follow the payment's provider rather than payments_mode:
-- test payments refund at once, and PayMongo payments are marked for paymongo-refunds.
-- Before, a PayMongo payment cancelled while payments_mode was 'mock' showed as refunded
-- without any money moving.
create or replace function public._cancel_booking(p_booking_id uuid, p_reason text)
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

  update public.payments
     set status = 'refunded', refunded_at = now()
   where booking_id = v_b.id and status = 'succeeded' and provider = 'mock';
  if found then
    update public.bookings set status = 'refunded' where id = v_b.id returning * into v_b;
  end if;

  update public.payments
     set refund_due_at = now()
   where booking_id = v_b.id and status = 'succeeded' and provider = 'paymongo'
     and refund_due_at is null;

  return v_b;
end;
$$;

-- ── Checkout and webhook ────────────────────────────────────────────────────

-- The hiker's held booking, if they can pay for it through PayMongo right now.
-- create-checkout calls this as the hiker before it opens a checkout.
create function public.payable_booking(p_booking_id uuid)
returns table (booking_reference text, amount_php numeric, party_size integer, trail text, trip text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
begin
  if (select payments_mode from public.app_config) <> 'live' then
    raise exception 'Payments run in test mode' using errcode = 'insufficient_privilege', hint = 'payments_unavailable';
  end if;

  select * into v_b from public.bookings where id = p_booking_id;
  if not found or v_b.booker_id is distinct from (select auth.uid()) then
    raise exception 'Booking not found' using errcode = 'no_data_found', hint = 'booking_not_found';
  end if;
  if v_b.status <> 'held' or v_b.hold_expires_at <= now() then
    raise exception 'A % booking cannot be paid', v_b.status
      using errcode = 'invalid_parameter_value', hint = 'not_payable';
  end if;

  return query
    select v_b.reference, v_b.total_php, v_b.seats, t.name, e.title
      from public.expeditions e
      join public.trails t on t.id = e.trail_id
     where e.id = v_b.expedition_id;
end;
$$;

-- A PayMongo payment landed (paymongo-webhook). Confirms the booking, or, when the booking
-- can't take it, keeps the payment for a refund and tells the hiker. Returns what happened:
-- 'confirmed', the refusal's hint, or 'booking_not_found'. Safe to call twice.
create function public.record_paymongo_payment(p_booking_id uuid, p_payment_ref text, p_amount_php numeric)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_b public.bookings;
  v_hint text;
begin
  select * into v_b from public.bookings where id = p_booking_id;
  if not found then
    return 'booking_not_found';
  end if;

  begin
    perform public.confirm_booking_payment(p_booking_id, 'paymongo', p_payment_ref, p_amount_php);
    return 'confirmed';
  exception when others then
    get stacked diagnostics v_hint = pg_exception_hint;
    if coalesce(v_hint, '') not in ('refund_required', 'not_payable', 'amount_mismatch') then
      raise;
    end if;
  end;

  insert into public.payments (booking_id, provider, provider_ref, amount_php, status, paid_at, refund_due_at)
  values (p_booking_id, 'paymongo', p_payment_ref, p_amount_php, 'succeeded', now(), now())
  on conflict (provider, provider_ref) do nothing;
  if found then
    perform public.notify(v_b.booker_id, 'payment_refunded',
      'Refunding your payment: ' || e.title,
      format('We couldn''t apply your payment of ₱%s to booking %s, so we''re refunding it in full. It can take a few days to reach you.',
             to_char(p_amount_php, 'FM999,999,990.00'), v_b.reference),
      '/bookings/' || v_b.id, false)
      from public.expeditions e
     where e.id = v_b.expedition_id;
  end if;
  return v_hint;
end;
$$;

-- ── Refunds ─────────────────────────────────────────────────────────────────

-- paymongo-refunds takes up to p_limit refunds to send. One it took and never reported
-- back on is offered again after 10 minutes.
create function public.claim_paymongo_refunds(p_limit integer default 20)
returns table (id uuid, payment_ref text, amount_php numeric)
language sql
security definer
set search_path = ''
as $$
  update public.payments p
     set refund_attempted_at = now()
   where p.id in (
     select q.id from public.payments q
      where q.provider = 'paymongo' and q.status = 'succeeded' and q.refund_due_at is not null
        and q.refund_ref is null and q.refund_error is null
        and (q.refund_attempted_at is null or q.refund_attempted_at < now() - interval '10 minutes')
      order by q.refund_due_at
      limit p_limit
      for update skip locked
   )
  returning p.id, p.provider_ref, p.amount_php;
$$;

-- PayMongo's word on a refund, from paymongo-refunds (just sent, or refused with an error
-- code) or from its refund webhook. A succeeded refund settles the payment, and a cancelled
-- booking shows as refunded. A failed one stops the retries and tells AkyatPH's admins.
create function public.record_paymongo_refund(
  p_payment_ref text, p_status text, p_refund_ref text default null, p_error text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments;
begin
  if p_status not in ('pending', 'processing', 'succeeded', 'failed') then
    raise exception 'Unknown refund status %', p_status
      using errcode = 'invalid_parameter_value', hint = 'invalid_status';
  end if;

  update public.payments
     set refund_ref = coalesce(p_refund_ref, refund_ref),
         -- A refund made in PayMongo's dashboard lands here too.
         refund_due_at = coalesce(refund_due_at, now()),
         refund_error = case when p_status = 'failed' then coalesce(p_error, 'failed') end,
         status = case when p_status = 'succeeded' then 'refunded'::public.payment_status else status end,
         refunded_at = case when p_status = 'succeeded' then now() end
   where provider = 'paymongo' and provider_ref = p_payment_ref and status = 'succeeded'
  returning * into v_payment;
  if not found then
    return;
  end if;

  if p_status = 'succeeded' then
    update public.bookings set status = 'refunded'
     where id = v_payment.booking_id and status = 'cancelled';
  elsif p_status = 'failed' then
    perform public.notify(p.id, 'refund_failed', 'Refund failed: ' || b.reference,
      format('PayMongo couldn''t refund ₱%s (payment %s, %s). Refund it from the PayMongo dashboard.',
             to_char(v_payment.amount_php, 'FM999,999,990.00'), p_payment_ref, coalesce(p_error, 'failed')),
      '/admin/bookings/' || b.id)
      from public.profiles p, public.bookings b
     where p.is_admin and b.id = v_payment.booking_id;
  end if;
end;
$$;

-- pg_cron, each minute: asks paymongo-refunds to send waiting refunds. Needs the Vault
-- secrets paymongo_refunds_url and service_role_key, and does nothing until both are set:
--
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/paymongo-refunds', 'paymongo_refunds_url');
create function public.request_paymongo_refunds()
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text;
  v_key text;
begin
  if not exists (
    select 1 from public.payments q
     where q.provider = 'paymongo' and q.status = 'succeeded' and q.refund_due_at is not null
       and q.refund_ref is null and q.refund_error is null
       and (q.refund_attempted_at is null or q.refund_attempted_at < now() - interval '10 minutes')
  ) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'paymongo_refunds_url';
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

select cron.schedule('send-paymongo-refunds', '* * * * *', $$select public.request_paymongo_refunds()$$);

-- ── Function privileges ─────────────────────────────────────────────────────

revoke execute on function
  public.payable_booking(uuid),
  public.record_paymongo_payment(uuid, text, numeric),
  public.claim_paymongo_refunds(integer),
  public.record_paymongo_refund(text, text, text, text),
  public.request_paymongo_refunds()
from public, anon, authenticated;

grant execute on function public.payable_booking(uuid) to authenticated;
grant execute on function
  public.record_paymongo_payment(uuid, text, numeric),
  public.claim_paymongo_refunds(integer),
  public.record_paymongo_refund(text, text, text, text)
to service_role;
