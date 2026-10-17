-- Narrow execute rights on the helper and trigger functions. Supabase's default
-- privileges let anon and authenticated call every new function over the API;
-- the booking functions were narrowed in their own migration, these were not.

revoke execute on function
  public.set_updated_at(),
  public.manila_today(),
  public.handle_new_user(),
  public.handle_new_operator(),
  public.expeditions_before_update(),
  public.expeditions_before_insert(),
  public.handle_new_expedition(),
  public.new_booking_reference(),
  public.handle_new_participant(),
  public.is_admin(),
  public.is_operator_member(uuid),
  public.is_operator_owner(uuid),
  public.operator_is_verified(uuid),
  public.can_manage_expedition(uuid),
  public.has_booking_on(uuid),
  public.owns_booking(uuid),
  public.can_manage_booking(uuid),
  public.can_view_participant(uuid),
  public.can_view_permit(uuid),
  public.parse_medical_path(text),
  public.can_write_medical_file(text),
  public.can_read_medical_file(text)
from public, anon, authenticated;

-- Policies run their helpers as the querying role, so each role needs execute on
-- the helpers its policies call. The public catalog (operators, trails, waypoints,
-- expeditions) is readable by anon.
grant execute on function
  public.manila_today(),
  public.is_admin(),
  public.is_operator_member(uuid),
  public.operator_is_verified(uuid),
  public.has_booking_on(uuid)
to anon, authenticated;

grant execute on function
  public.is_operator_owner(uuid),
  public.can_manage_expedition(uuid),
  public.owns_booking(uuid),
  public.can_manage_booking(uuid),
  public.can_view_participant(uuid),
  public.can_view_permit(uuid),
  public.can_write_medical_file(text),
  public.can_read_medical_file(text)
to authenticated;

-- Trigger functions, new_booking_reference() and parse_medical_path() are only
-- called by triggers, column defaults inside security-definer functions, and other
-- security-definer functions, so no client role needs them.
