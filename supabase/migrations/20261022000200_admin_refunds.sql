-- Admins cancel and refund a booking (design doc: admins issue refunds), with the
-- decision in the audit log. Bookers and operators keep using cancel_booking().
create function public.admin_cancel_booking(p_booking_id uuid, p_reason text)
returns public.bookings
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before public.booking_status;
  v_b public.bookings;
begin
  if not public.is_admin() then
    raise exception 'Admins only' using errcode = 'insufficient_privilege', hint = 'admin_only';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception 'Give a reason' using errcode = 'invalid_parameter_value', hint = 'reason_required';
  end if;

  select status into v_before from public.bookings where id = p_booking_id;
  v_b := public._cancel_booking(p_booking_id, left(p_reason, 500));

  insert into public.audit_log (actor_id, action, subject_table, subject_id, detail)
  values (auth.uid(), 'booking.cancelled', 'bookings', p_booking_id,
          jsonb_build_object('reference', v_b.reference, 'from', v_before, 'to', v_b.status,
                             'reason', left(p_reason, 500)));
  return v_b;
end;
$$;

revoke execute on function public.admin_cancel_booking(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_cancel_booking(uuid, text) to authenticated;
