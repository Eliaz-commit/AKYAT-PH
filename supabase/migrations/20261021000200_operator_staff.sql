-- Operator teams. An owner invites someone by email and sends them the invite link; they
-- sign in with that email and accept. Following the design doc's roles, owners set up
-- trips (dates, seats, prices), cancel them, and manage the team; staff run trips:
-- permits, medical checks, check-in, and guides.

-- ── Invites ─────────────────────────────────────────────────────────────────

create table public.operator_invites (
  id uuid primary key default gen_random_uuid(),
  operator_id uuid not null references public.operators (id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and email like '_%@_%'),
  role public.operator_member_role not null default 'staff',
  -- The secret in the invite link. Only the operator's owners can read it.
  token text not null unique
    default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  accepted_by uuid references public.profiles (id) on delete set null,
  accepted_at timestamptz,
  revoked_at timestamptz
);
-- One open invite per address per operator; inviting the address again replaces it.
create unique index operator_invites_open_idx on public.operator_invites (operator_id, email)
  where accepted_at is null and revoked_at is null;

alter table public.operator_invites enable row level security;
revoke all on public.operator_invites from anon, authenticated;
grant select on public.operator_invites to authenticated;

create policy "Owners and admins read their operator's invites" on public.operator_invites
  for select to authenticated using (public.is_operator_owner(operator_id) or public.is_admin());

-- Owners invite people by email. Returns the invite, token included, for the link.
create function public.create_operator_invite(
  p_operator_id uuid, p_email text, p_role public.operator_member_role default 'staff'
)
returns public.operator_invites
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_invite public.operator_invites;
begin
  if not (public.is_operator_owner(p_operator_id) or public.is_admin()) then
    raise exception 'Only the owner can invite people' using errcode = 'insufficient_privilege', hint = 'owner_only';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'That email doesn''t look right' using errcode = 'invalid_parameter_value', hint = 'invalid_email';
  end if;
  if exists (
    select 1 from public.operator_members m join auth.users u on u.id = m.user_id
     where m.operator_id = p_operator_id and lower(u.email) = v_email
  ) then
    raise exception 'That person is already on the team' using errcode = 'unique_violation', hint = 'already_member';
  end if;

  -- Inviting the same address again replaces the open invite, so old links stop working.
  update public.operator_invites set revoked_at = now()
   where operator_id = p_operator_id and email = v_email and accepted_at is null and revoked_at is null;

  insert into public.operator_invites (operator_id, email, role, invited_by)
  values (p_operator_id, v_email, coalesce(p_role, 'staff'), auth.uid())
  returning * into v_invite;
  return v_invite;
end;
$$;

create function public.revoke_operator_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_operator uuid;
begin
  select operator_id into v_operator from public.operator_invites where id = p_invite_id;
  if v_operator is null or not (public.is_operator_owner(v_operator) or public.is_admin()) then
    raise exception 'Invite not found' using errcode = 'no_data_found', hint = 'invite_not_found';
  end if;
  update public.operator_invites set revoked_at = now()
   where id = p_invite_id and accepted_at is null and revoked_at is null;
end;
$$;

-- What an invite link offers, so its page can say who invited whom before accepting.
-- The token is the secret: whoever has the link may look. No row if it doesn't exist.
create function public.preview_operator_invite(p_token text)
returns table (operator_name text, role public.operator_member_role, email text, expires_at timestamptz, status text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name, i.role, i.email, i.expires_at,
         case
           when i.revoked_at is not null then 'revoked'
           when i.accepted_at is not null then 'accepted'
           when i.expires_at < now() then 'expired'
           else 'open'
         end
    from public.operator_invites i
    join public.operators o on o.id = i.operator_id
   where i.token = p_token;
$$;

-- The invitee joins. They must be signed in with the invited address, and in v1 a
-- person works for one operator (multi-branch operators are deferred). Returns the
-- operator's id.
create function public.accept_operator_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.operator_invites;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;

  select * into v_invite from public.operator_invites where token = p_token for update;
  if not found or v_invite.revoked_at is not null then
    raise exception 'This invite link doesn''t work' using errcode = 'no_data_found', hint = 'invite_not_found';
  end if;
  if v_invite.accepted_at is not null then
    raise exception 'This invite was already used' using errcode = 'invalid_parameter_value', hint = 'invite_used';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'This invite has expired' using errcode = 'invalid_parameter_value', hint = 'invite_expired';
  end if;
  if (select lower(u.email) from auth.users u where u.id = v_user) is distinct from v_invite.email then
    raise exception 'This invite is for another email address'
      using errcode = 'insufficient_privilege', hint = 'invite_wrong_email';
  end if;
  if exists (select 1 from public.operator_members where user_id = v_user) then
    raise exception 'You are already on an operator''s team' using errcode = 'unique_violation', hint = 'already_member';
  end if;

  insert into public.operator_members (operator_id, user_id, role)
  values (v_invite.operator_id, v_user, v_invite.role);
  update public.operator_invites set accepted_at = now(), accepted_by = v_user where id = v_invite.id;
  return v_invite.operator_id;
end;
$$;

-- ── The team ────────────────────────────────────────────────────────────────

-- An operator's members with their names and sign-in emails, for its own members and
-- admins. Profiles are private, so this is how teammates see each other. Owners first.
create function public.operator_team(p_operator_id uuid)
returns table (user_id uuid, full_name text, email text, role public.operator_member_role, joined_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, p.full_name, u.email::text, m.role, m.created_at
    from public.operator_members m
    join public.profiles p on p.id = m.user_id
    join auth.users u on u.id = m.user_id
   where m.operator_id = p_operator_id
     and (public.is_operator_member(p_operator_id) or public.is_admin())
   order by m.role, p.full_name;
$$;

-- Owners promote staff to owner and back. An operator always keeps one owner.
create function public.set_operator_member_role(
  p_operator_id uuid, p_user_id uuid, p_role public.operator_member_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_current public.operator_member_role;
begin
  if not (public.is_operator_owner(p_operator_id) or public.is_admin()) then
    raise exception 'Only the owner can change roles' using errcode = 'insufficient_privilege', hint = 'owner_only';
  end if;
  -- Lock the team so two owners can't demote each other at the same moment.
  perform 1 from public.operator_members where operator_id = p_operator_id for update;
  select role into v_current from public.operator_members
   where operator_id = p_operator_id and user_id = p_user_id;
  if not found then
    raise exception 'Member not found' using errcode = 'no_data_found', hint = 'member_not_found';
  end if;
  if v_current = 'owner' and p_role <> 'owner' and not exists (
    select 1 from public.operator_members
     where operator_id = p_operator_id and role = 'owner' and user_id <> p_user_id
  ) then
    raise exception 'An operator needs at least one owner' using errcode = 'invalid_parameter_value', hint = 'last_owner';
  end if;
  update public.operator_members set role = p_role
   where operator_id = p_operator_id and user_id = p_user_id;
end;
$$;

-- Owners remove anyone and anyone can leave, except the last owner.
create function public.remove_operator_member(p_operator_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role public.operator_member_role;
begin
  if not (
    public.is_operator_owner(p_operator_id) or public.is_admin()
    or (p_user_id = auth.uid() and public.is_operator_member(p_operator_id))
  ) then
    raise exception 'Only the owner can remove people' using errcode = 'insufficient_privilege', hint = 'owner_only';
  end if;
  perform 1 from public.operator_members where operator_id = p_operator_id for update;
  select role into v_role from public.operator_members
   where operator_id = p_operator_id and user_id = p_user_id;
  if not found then
    raise exception 'Member not found' using errcode = 'no_data_found', hint = 'member_not_found';
  end if;
  if v_role = 'owner' and not exists (
    select 1 from public.operator_members
     where operator_id = p_operator_id and role = 'owner' and user_id <> p_user_id
  ) then
    raise exception 'An operator needs at least one owner' using errcode = 'invalid_parameter_value', hint = 'last_owner';
  end if;
  delete from public.operator_members where operator_id = p_operator_id and user_id = p_user_id;
end;
$$;

-- Membership now changes only through the functions above, so nobody is added to a team
-- without accepting and the last owner can't be removed.
revoke insert, update, delete on public.operator_members from authenticated;
drop policy "Owners add members" on public.operator_members;
drop policy "Owners change roles" on public.operator_members;
drop policy "Owners remove other members" on public.operator_members;

-- ── Owners set up trips ─────────────────────────────────────────────────────
-- Staff read every trip of their operator but can't create, edit, or delete one, so
-- prices and seats stay the owner's call.

drop policy "Operator staff create expeditions" on public.expeditions;
drop policy "Operator staff edit expeditions" on public.expeditions;
drop policy "Operator staff delete empty drafts" on public.expeditions;

create policy "Owners create expeditions" on public.expeditions
  for insert to authenticated
  with check (
    public.is_operator_owner(operator_id)
    and (status = 'draft' or (status = 'published' and public.operator_is_verified(operator_id)))
  );
create policy "Owners and admins edit expeditions" on public.expeditions
  for update to authenticated
  using (public.is_operator_owner(operator_id) or public.is_admin())
  with check (
    (public.is_operator_owner(operator_id) or public.is_admin())
    and (status = 'draft' or (status = 'published' and public.operator_is_verified(operator_id)))
  );
create policy "Owners delete empty drafts" on public.expeditions
  for delete to authenticated
  using (public.is_operator_owner(operator_id) and status = 'draft' and seats_taken = 0);

-- Cancelling refunds every paid booking, so it's the owner's call too. Staff can still
-- record a rejected permit, which cancels the trip because the park said no.
create or replace function public.cancel_expedition(p_expedition_id uuid, p_reason text)
returns public.expeditions
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_e public.expeditions;
begin
  if not public.can_manage_expedition(p_expedition_id) then
    raise exception 'Expedition not found' using errcode = 'no_data_found', hint = 'expedition_not_found';
  end if;
  select * into v_e from public.expeditions where id = p_expedition_id for update;
  if not (public.is_operator_owner(v_e.operator_id) or public.is_admin()) then
    raise exception 'Only the owner can cancel a trip' using errcode = 'insufficient_privilege', hint = 'owner_only';
  end if;
  if v_e.status not in ('draft', 'published') then
    raise exception 'A % trip cannot be cancelled', v_e.status
      using errcode = 'invalid_parameter_value', hint = 'expedition_closed';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Give hikers a reason' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;
  perform public._cancel_expedition(p_expedition_id, left(p_reason, 500));
  select * into v_e from public.expeditions where id = p_expedition_id;
  return v_e;
end;
$$;

-- ── Execute privileges ──────────────────────────────────────────────────────

revoke execute on function
  public.create_operator_invite(uuid, text, public.operator_member_role),
  public.revoke_operator_invite(uuid),
  public.preview_operator_invite(text),
  public.accept_operator_invite(text),
  public.operator_team(uuid),
  public.set_operator_member_role(uuid, uuid, public.operator_member_role),
  public.remove_operator_member(uuid, uuid)
from public, anon, authenticated;

grant execute on function
  public.create_operator_invite(uuid, text, public.operator_member_role),
  public.revoke_operator_invite(uuid),
  public.preview_operator_invite(text),
  public.accept_operator_invite(text),
  public.operator_team(uuid),
  public.set_operator_member_role(uuid, uuid, public.operator_member_role),
  public.remove_operator_member(uuid, uuid)
to authenticated;
