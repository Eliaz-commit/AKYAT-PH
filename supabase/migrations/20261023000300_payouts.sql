-- Payouts. Hikers pay AkyatPH; after a trip ends, AkyatPH sends the operator what its hikers
-- paid minus AkyatPH's commission (design doc: the operator pays the commission, at a rate
-- stored per operator). When a trip completes, a payout row records the amounts as they
-- stand then. An admin sends the money (a bank transfer or e-wallet, outside the app) and
-- marks the payout paid with the transfer reference; the owners hear about it. Owners and
-- admins see payouts; staff don't (design doc: owners see payouts).

create type public.payout_status as enum ('pending', 'paid');

-- ── Commission ──────────────────────────────────────────────────────────────
-- Its own table rather than a column on operators: every operators column is readable by
-- anyone, and the rate is between AkyatPH and the operator.

create table public.operator_terms (
  operator_id uuid primary key references public.operators (id) on delete cascade,
  -- AkyatPH's share of each paid booking: 0.1000 is 10%.
  commission_rate numeric(5, 4) not null default 0.1000
    check (commission_rate >= 0 and commission_rate <= 0.5),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

alter table public.operator_terms enable row level security;
revoke all on public.operator_terms from anon, authenticated;
grant select on public.operator_terms to authenticated;
create policy "Owners and admins read their operator's terms" on public.operator_terms
  for select to authenticated using (public.is_operator_owner(operator_id) or public.is_admin());

-- Every operator starts on the standard rate.
insert into public.operator_terms (operator_id) select id from public.operators;

create function public.handle_new_operator_terms()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.operator_terms (operator_id) values (new.id) on conflict do nothing;
  return null;
end;
$$;

create trigger on_operator_created_terms after insert on public.operators
  for each row execute function public.handle_new_operator_terms();

-- Admins set an operator's rate, from 0 to 50%. It applies to trips that complete after the
-- change; finished payouts keep the rate they were worked out with. Logged.
create function public.set_operator_commission(p_operator_id uuid, p_rate numeric)
returns public.operator_terms
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before numeric(5, 4);
  v_terms public.operator_terms;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;
  if p_rate is null or p_rate < 0 or p_rate > 0.5 then
    raise exception 'The commission is between 0 and 50%%'
      using errcode = 'invalid_parameter_value', hint = 'invalid_commission';
  end if;

  select commission_rate into v_before from public.operator_terms where operator_id = p_operator_id for update;
  if not found then
    raise exception 'Operator not found' using errcode = 'no_data_found', hint = 'operator_not_found';
  end if;

  update public.operator_terms
     set commission_rate = round(p_rate, 4), updated_at = now(), updated_by = (select auth.uid())
   where operator_id = p_operator_id
  returning * into v_terms;

  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values ((select auth.uid()), 'operator.commission', 'operators', p_operator_id,
          jsonb_build_object('from', v_before, 'to', v_terms.commission_rate));
  return v_terms;
end;
$$;

-- ── Payouts ─────────────────────────────────────────────────────────────────

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.operators (id) on delete restrict,
  expedition_id uuid not null unique references public.expeditions (id) on delete restrict,
  -- Seats on the trip's paid bookings.
  hikers integer not null check (hikers > 0),
  gross_php numeric(10, 2) not null check (gross_php >= 0),
  commission_rate numeric(5, 4) not null check (commission_rate >= 0 and commission_rate <= 0.5),
  commission_php numeric(10, 2) not null check (commission_php >= 0),
  net_php numeric(10, 2) not null check (net_php >= 0),
  status public.payout_status not null default 'pending',
  paid_at timestamptz,
  -- The bank or e-wallet transfer reference.
  paid_reference text check (char_length(paid_reference) <= 120),
  paid_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payouts_amounts_ck check (commission_php + net_php = gross_php),
  constraint payouts_paid_ck check ((status = 'paid') = (paid_at is not null and paid_reference is not null))
);
create index payouts_operator_idx on public.payouts (operator_id, created_at desc);
create index payouts_pending_idx on public.payouts (created_at) where status = 'pending';

create trigger payouts_updated_at before update on public.payouts
  for each row execute function public.set_updated_at();

alter table public.payouts enable row level security;
revoke all on public.payouts from anon, authenticated;
grant select on public.payouts to authenticated;
create policy "Owners and admins read payouts" on public.payouts
  for select to authenticated using (public.is_operator_owner(operator_id) or public.is_admin());

-- Internal: works out a completed trip's payout from its paid bookings. Does nothing for a
-- trip that isn't completed, had no paid hikers, or already has a payout.
create function public._create_payout(p_expedition_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_operator uuid;
  v_hikers integer;
  v_gross numeric(10, 2);
  v_rate numeric(5, 4);
  v_commission numeric(10, 2);
begin
  select e.operator_id into v_operator
    from public.expeditions e
   where e.id = p_expedition_id and e.status = 'completed';
  if v_operator is null then
    return;
  end if;

  -- When a trip completes, its paid bookings complete with it.
  select coalesce(sum(b.seats), 0)::integer, coalesce(sum(b.total_php), 0)
    into v_hikers, v_gross
    from public.bookings b
   where b.expedition_id = p_expedition_id and b.status = 'completed';
  if v_hikers = 0 then
    return;
  end if;

  select t.commission_rate into v_rate from public.operator_terms t where t.operator_id = v_operator;
  v_rate := coalesce(v_rate, 0.1000);
  v_commission := round(v_gross * v_rate, 2);

  insert into public.payouts (operator_id, expedition_id, hikers, gross_php, commission_rate, commission_php, net_php)
  values (v_operator, p_expedition_id, v_hikers, v_gross, v_rate, v_commission, v_gross - v_commission)
  on conflict (expedition_id) do nothing;
end;
$$;

create function public.handle_trip_completed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public._create_payout(new.id);
  return null;
end;
$$;

-- complete_finished_expeditions() completes the bookings first, then the trip.
create trigger expeditions_payout after update of status on public.expeditions
  for each row when (new.status = 'completed' and old.status is distinct from 'completed')
  execute function public.handle_trip_completed();

-- Trips that finished before payouts existed.
select public._create_payout(id) from public.expeditions where status = 'completed';

-- ── Paying out ──────────────────────────────────────────────────────────────

-- Notifications for owners when their payout is sent. Mirrored in
-- packages/schemas/src/constants.ts (NOTIFICATION_KINDS).
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'booking_confirmed', 'booking_expired', 'booking_cancelled', 'permit_updated',
  'clearance_reviewed', 'trip_completed', 'review_replied',
  'booking_paid', 'booking_cancelled_by_hiker', 'clearance_submitted', 'review_posted',
  'member_joined', 'operator_verification', 'operator_registered',
  'payout_paid'
));

-- An admin records that the money was sent, with the transfer reference. Logged, and the
-- operator's owners are told.
create function public.mark_payout_paid(p_payout_id uuid, p_reference text)
returns public.payouts
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reference text := nullif(left(btrim(coalesce(p_reference, '')), 120), '');
  v_p public.payouts;
  v_trip public.expeditions;
  v_amount text;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;
  if v_reference is null then
    raise exception 'Enter the transfer reference'
      using errcode = 'invalid_parameter_value', hint = 'reference_required';
  end if;

  select * into v_p from public.payouts where id = p_payout_id for update;
  if not found then
    raise exception 'Payout not found' using errcode = 'no_data_found', hint = 'payout_not_found';
  end if;
  if v_p.status = 'paid' then
    raise exception 'This payout was already sent'
      using errcode = 'invalid_parameter_value', hint = 'payout_already_paid';
  end if;

  update public.payouts
     set status = 'paid', paid_at = now(), paid_reference = v_reference, paid_by = (select auth.uid())
   where id = p_payout_id
  returning * into v_p;

  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values ((select auth.uid()), 'payout.paid', 'payouts', v_p.id,
          jsonb_build_object('operator_id', v_p.operator_id, 'expedition_id', v_p.expedition_id,
                             'net_php', v_p.net_php, 'reference', v_reference));

  select * into v_trip from public.expeditions where id = v_p.expedition_id;
  -- ₱4,500, or ₱4,500.50 when there are centavos, as the apps write money.
  v_amount := '₱' || case
    when v_p.net_php = trunc(v_p.net_php) then to_char(v_p.net_php, 'FM999,999,990')
    else to_char(v_p.net_php, 'FM999,999,990.00')
  end;
  perform public.notify_operator(v_p.operator_id, 'payout_paid', 'Payout sent: ' || v_amount,
    format('%s, %s. Transfer reference %s.', v_trip.title, to_char(v_trip.start_date, 'Mon FMDD, YYYY'), v_reference),
    '/operator/payouts', true);
  return v_p;
end;
$$;

-- ── Execute privileges ──────────────────────────────────────────────────────

revoke execute on function
  public.handle_new_operator_terms(),
  public.set_operator_commission(uuid, numeric),
  public._create_payout(uuid),
  public.handle_trip_completed(),
  public.mark_payout_paid(uuid, text)
from public, anon, authenticated;

-- Both check for an admin.
grant execute on function
  public.set_operator_commission(uuid, numeric),
  public.mark_payout_paid(uuid, text)
to authenticated;
