-- Reject impossible birthdates: none in the future (Manila time), none over 120 years ago.
-- A trigger, not a CHECK, because "today" changes. The mobile and web schemas check the same.

create function public.check_participant_birthdate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.birthdate > public.manila_today()
     or new.birthdate < public.manila_today() - interval '120 years' then
    raise exception 'Birthdate must be a real date of birth'
      using errcode = 'invalid_parameter_value', hint = 'invalid_birthdate';
  end if;
  return new;
end;
$$;

revoke execute on function public.check_participant_birthdate() from public, anon, authenticated;

create trigger participants_birthdate_check
  before insert or update of birthdate on public.participants
  for each row execute function public.check_participant_birthdate();
