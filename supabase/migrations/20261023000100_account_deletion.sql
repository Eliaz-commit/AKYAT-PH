-- Hikers delete their own account, from the app or the website. RA 10173 gives them the
-- right to have their data erased, and the app stores require an in-app way to do it.
--
-- Deleting the sign-in account cascades to the profile and everything that is only theirs:
-- plant finds, notifications, reviews, and team memberships. Bookings and their payments
-- stay for the operator's books, without a person behind them: the booker is cleared, and
-- every hiker's details on those bookings (names, birthdates, contacts, clearances) go.
--
-- Two things stop it, so nobody loses a paid seat or strands a business by accident:
--   * a paid booking on a trip that hasn't finished (cancel it first, which refunds it);
--   * being the only owner of an operator (make a teammate an owner first).
-- Unpaid holds are cancelled on the way out.
--
-- Files: SQL can't delete storage files. The deleted hikers' medical certificates are left
-- without a participant, and the daily purge-medical-files run deletes those. The apps
-- delete the hiker's plant photos through the Storage API before calling
-- delete_my_account().

-- Bookings outlive the account that made them.
alter table public.bookings alter column booker_id drop not null;
alter table public.bookings drop constraint bookings_booker_id_fkey;
alter table public.bookings
  add constraint bookings_booker_id_fkey
  foreign key (booker_id) references public.profiles (id) on delete set null;

-- What stops the signed-in user from deleting their account; no rows when nothing does.
--   'paid_booking': label is the trip's title, ref the booking's id
--   'only_owner':   label is the operator's name, ref the operator's id
create function public.account_deletion_blockers()
returns table (reason text, label text, ref uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select 'paid_booking', e.title, b.id
    from public.bookings b
    join public.expeditions e on e.id = b.expedition_id
   where b.booker_id = (select auth.uid())
     and b.status in ('confirmed', 'checked_in')
  union all
  select 'only_owner', o.name, o.id
    from public.operator_members m
    join public.operators o on o.id = m.operator_id
   where m.user_id = (select auth.uid())
     and m.role = 'owner'
     and not exists (
       select 1 from public.operator_members other
        where other.operator_id = m.operator_id and other.role = 'owner' and other.user_id <> m.user_id
     )
  order by 1, 2;
$$;

-- Deletes the signed-in user's account, as described at the top of this file.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_blocker record;
  v_held uuid;
  v_kept integer;
begin
  if v_user is null then
    raise exception 'Sign in first' using errcode = 'insufficient_privilege', hint = 'not_signed_in';
  end if;

  -- Hold the account's bookings and teams still while deciding, so a payment can't land
  -- and a co-owner can't leave in between.
  perform 1 from public.bookings where booker_id = v_user for update;
  perform 1 from public.operator_members
   where operator_id in (select operator_id from public.operator_members where user_id = v_user)
     for update;

  select * into v_blocker from public.account_deletion_blockers() limit 1;
  if found then
    if v_blocker.reason = 'paid_booking' then
      raise exception 'Cancel your booking for % first', v_blocker.label
        using errcode = 'invalid_parameter_value', hint = 'account_has_paid_booking';
    end if;
    raise exception 'You are the only owner of %', v_blocker.label
      using errcode = 'invalid_parameter_value', hint = 'account_only_owner';
  end if;

  -- Unpaid holds give their seats back.
  for v_held in select id from public.bookings where booker_id = v_user and status = 'held' loop
    perform public._cancel_booking(v_held, 'The hiker deleted their account');
  end loop;

  -- The hikers' details go. The bookings and their payments stay, nameless, for the
  -- operator's books.
  delete from public.participants p
   using public.bookings b
   where b.id = p.booking_id and b.booker_id = v_user;
  select count(*) into v_kept from public.bookings where booker_id = v_user;

  -- No name or email: only that an account was deleted, and when.
  insert into public.audit_log (action, subject_table, subject_id, detail)
  values ('account.deleted', 'profiles', v_user, jsonb_build_object('bookings_kept', v_kept));

  -- Cascades to the profile and everything that hangs off it.
  delete from auth.users where id = v_user;
end;
$$;

revoke execute on function
  public.account_deletion_blockers(),
  public.delete_my_account()
from public, anon, authenticated;

grant execute on function
  public.account_deletion_blockers(),
  public.delete_my_account()
to authenticated;
