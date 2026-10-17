-- Row-level security. The rule of thumb:
--   * Clients read through RLS policies.
--   * Clients write only the columns granted below; every state change
--     (seats, booking status, permit stage, clearances, verification) goes
--     through a security-definer function in the next migration.

-- ── Helpers (security definer so policies don't recurse through RLS) ────────

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = (select auth.uid())), false);
$$;

create function public.is_operator_member(p_operator_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.operator_members m
    where m.operator_id = p_operator_id and m.user_id = (select auth.uid())
  );
$$;

create function public.is_operator_owner(p_operator_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.operator_members m
    where m.operator_id = p_operator_id and m.user_id = (select auth.uid()) and m.role = 'owner'
  );
$$;

create function public.operator_is_verified(p_operator_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.operators o where o.id = p_operator_id and o.verification_status = 'verified'
  );
$$;

-- Operator staff of the expedition's operator, or an admin.
create function public.can_manage_expedition(p_expedition_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_admin() or exists (
    select 1
    from public.expeditions e
    join public.operator_members m on m.operator_id = e.operator_id
    where e.id = p_expedition_id and m.user_id = (select auth.uid())
  );
$$;

-- The current user has any booking (any status) on this expedition.
create function public.has_booking_on(p_expedition_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.expedition_id = p_expedition_id and b.booker_id = (select auth.uid())
  );
$$;

create function public.owns_booking(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b where b.id = p_booking_id and b.booker_id = (select auth.uid())
  );
$$;

create function public.can_manage_booking(p_booking_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.bookings b
    where b.id = p_booking_id and public.can_manage_expedition(b.expedition_id)
  );
$$;

create function public.can_view_participant(p_participant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.participants p
    where p.id = p_participant_id
      and (public.owns_booking(p.booking_id) or public.can_manage_booking(p.booking_id))
  );
$$;

create function public.can_view_permit(p_permit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.permits pm
    where pm.id = p_permit_id
      and (public.can_manage_expedition(pm.expedition_id) or public.has_booking_on(pm.expedition_id))
  );
$$;

-- ── Table privileges ────────────────────────────────────────────────────────
-- Start from nothing for client roles, then grant back exactly what's needed.

revoke all on all tables in schema public from anon, authenticated;

grant select on public.app_config, public.trails, public.waypoints, public.operators, public.expeditions
  to anon, authenticated;

grant select on
  public.profiles, public.operator_members, public.guides, public.permits, public.permit_events,
  public.bookings, public.participants, public.clearances, public.payments, public.audit_log
  to authenticated;

grant update (full_name, phone, emergency_contact_name, emergency_contact_phone)
  on public.profiles to authenticated;

grant insert (name, slug, contact_email, contact_phone, dot_accreditation_no, mayors_permit_no, business_registration_no),
      update (name, contact_email, contact_phone, dot_accreditation_no, mayors_permit_no, business_registration_no)
  on public.operators to authenticated;

grant insert (operator_id, user_id, role), update (role), delete
  on public.operator_members to authenticated;

grant insert, update, delete on public.trails, public.waypoints to authenticated; -- admin only, via RLS

grant insert (operator_id, full_name, accreditation_no, association, phone, user_id),
      update (full_name, accreditation_no, association, phone, user_id),
      delete
  on public.guides to authenticated;

grant insert (trail_id, operator_id, title, start_date, end_date, capacity, min_participants, price_php,
              itinerary, inclusions, meeting_point, meeting_at, status),
      update (title, start_date, end_date, capacity, min_participants, price_php,
              itinerary, inclusions, meeting_point, meeting_at, status),
      delete
  on public.expeditions to authenticated;

grant update (full_name, birthdate, phone, emergency_contact_name, emergency_contact_phone)
  on public.participants to authenticated;

-- ── RLS ─────────────────────────────────────────────────────────────────────

alter table public.app_config enable row level security;
alter table public.profiles enable row level security;
alter table public.operators enable row level security;
alter table public.operator_members enable row level security;
alter table public.trails enable row level security;
alter table public.waypoints enable row level security;
alter table public.guides enable row level security;
alter table public.expeditions enable row level security;
alter table public.permits enable row level security;
alter table public.permit_events enable row level security;
alter table public.bookings enable row level security;
alter table public.participants enable row level security;
alter table public.clearances enable row level security;
alter table public.payments enable row level security;
alter table public.audit_log enable row level security;

create policy "Anyone reads app config" on public.app_config
  for select to anon, authenticated using (true);

-- profiles
create policy "Users read their own profile; admins read all" on public.profiles
  for select to authenticated using (id = (select auth.uid()) or public.is_admin());
create policy "Users update their own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- operators
create policy "Verified operators are public; members and admins see their own" on public.operators
  for select to anon, authenticated
  using (verification_status = 'verified' or public.is_operator_member(id) or public.is_admin());
create policy "Signed-in users can register an operator" on public.operators
  for insert to authenticated with check (created_by = (select auth.uid()));
create policy "Owners and admins update operator details" on public.operators
  for update to authenticated
  using (public.is_operator_owner(id) or public.is_admin())
  with check (public.is_operator_owner(id) or public.is_admin());

-- operator_members
create policy "Members see their team" on public.operator_members
  for select to authenticated using (public.is_operator_member(operator_id) or public.is_admin());
create policy "Owners add members" on public.operator_members
  for insert to authenticated with check (public.is_operator_owner(operator_id) or public.is_admin());
create policy "Owners change roles" on public.operator_members
  for update to authenticated
  using (public.is_operator_owner(operator_id) or public.is_admin())
  with check (public.is_operator_owner(operator_id) or public.is_admin());
create policy "Owners remove other members" on public.operator_members
  for delete to authenticated
  using ((public.is_operator_owner(operator_id) and user_id <> (select auth.uid())) or public.is_admin());

-- trails, waypoints
create policy "Published trails are public" on public.trails
  for select to anon, authenticated using (is_published or public.is_admin());
create policy "Admins insert trails" on public.trails
  for insert to authenticated with check (public.is_admin());
create policy "Admins update trails" on public.trails
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins delete trails" on public.trails
  for delete to authenticated using (public.is_admin());

create policy "Waypoints of published trails are public" on public.waypoints
  for select to anon, authenticated
  using (exists (select 1 from public.trails t where t.id = trail_id and (t.is_published or public.is_admin())));
create policy "Admins insert waypoints" on public.waypoints
  for insert to authenticated with check (public.is_admin());
create policy "Admins update waypoints" on public.waypoints
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "Admins delete waypoints" on public.waypoints
  for delete to authenticated using (public.is_admin());

-- guides
create policy "Operator staff manage their guides (select)" on public.guides
  for select to authenticated using (public.is_operator_member(operator_id) or public.is_admin());
create policy "Operator staff manage their guides (insert)" on public.guides
  for insert to authenticated with check (public.is_operator_member(operator_id) or public.is_admin());
create policy "Operator staff manage their guides (update)" on public.guides
  for update to authenticated
  using (public.is_operator_member(operator_id) or public.is_admin())
  with check (public.is_operator_member(operator_id) or public.is_admin());
create policy "Operator staff manage their guides (delete)" on public.guides
  for delete to authenticated using (public.is_operator_member(operator_id) or public.is_admin());

-- expeditions
create policy "Published trips of verified operators are public" on public.expeditions
  for select to anon, authenticated
  using (
    (status in ('published', 'completed') and public.operator_is_verified(operator_id))
    or public.is_operator_member(operator_id)
    or public.has_booking_on(id)
    or public.is_admin()
  );
-- Staff can draft anything; publishing needs a verified operator. Cancelling and
-- completing go through functions so bookings are handled with them.
create policy "Operator staff create expeditions" on public.expeditions
  for insert to authenticated
  with check (
    public.is_operator_member(operator_id)
    and (status = 'draft' or (status = 'published' and public.operator_is_verified(operator_id)))
  );
create policy "Operator staff edit expeditions" on public.expeditions
  for update to authenticated
  using (public.is_operator_member(operator_id) or public.is_admin())
  with check (
    (public.is_operator_member(operator_id) or public.is_admin())
    and (status = 'draft' or (status = 'published' and public.operator_is_verified(operator_id)))
  );
create policy "Operator staff delete empty drafts" on public.expeditions
  for delete to authenticated
  using (public.is_operator_member(operator_id) and status = 'draft' and seats_taken = 0);

-- permits, permit_events: read here, write through advance_permit()
create policy "Staff and booked hikers read permits" on public.permits
  for select to authenticated
  using (public.can_manage_expedition(expedition_id) or public.has_booking_on(expedition_id));
create policy "Staff and booked hikers read permit history" on public.permit_events
  for select to authenticated using (public.can_view_permit(permit_id));

-- bookings: read only; written by hold_seats(), mock_pay(), cancel_booking(), check_in_booking()
create policy "Bookers and operator staff read bookings" on public.bookings
  for select to authenticated
  using (booker_id = (select auth.uid()) or public.can_manage_expedition(expedition_id));

-- participants
create policy "Bookers and operator staff read participants" on public.participants
  for select to authenticated
  using (public.owns_booking(booking_id) or public.can_manage_booking(booking_id));
create policy "Bookers correct participant details on active bookings" on public.participants
  for update to authenticated
  using (
    public.owns_booking(booking_id)
    and exists (select 1 from public.bookings b where b.id = booking_id and b.status in ('held', 'confirmed'))
  )
  with check (public.owns_booking(booking_id));

-- clearances: read here, write through submit_clearance() / review_clearance()
create policy "Bookers and operator staff read clearances" on public.clearances
  for select to authenticated using (public.can_view_participant(participant_id));

-- payments: read only
create policy "Bookers and operator staff read payments" on public.payments
  for select to authenticated
  using (public.owns_booking(booking_id) or public.can_manage_booking(booking_id));

-- audit log: admins only
create policy "Admins read the audit log" on public.audit_log
  for select to authenticated using (public.is_admin());
