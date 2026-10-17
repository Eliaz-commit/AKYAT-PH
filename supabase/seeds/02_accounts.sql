-- Local test accounts and demo bookings. Loaded by `supabase db reset` after 01_catalog.sql.
-- Never run against the hosted dev project or production: the accounts share a published password.
--
-- Test accounts (password: see "Local test accounts" in README.md):
--   admin@akyatph.test        platform admin
--   owner@summittrails.test   owner, Summit Trails Co. (verified operator)
--   owner@ridgeline.test      owner, Ridgeline Treks (pending verification)
--   hiker@akyatph.test        hiker with a confirmed Pulag booking
--   hiker2@akyatph.test       hiker with a held Ulap booking
--

-- ── Users ───────────────────────────────────────────────────────────────────

create function pg_temp.seed_user(p_id uuid, p_email text, p_name text)
returns void
language plpgsql
as $$
begin
  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    '00000000-0000-0000-0000-000000000000', p_id, 'authenticated', 'authenticated', p_email,
    extensions.crypt('QFkdbMByhGa9UTEE', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name), now(), now(),
    '', '', '', ''
  );
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (
    gen_random_uuid(), p_id, p_id::text,
    jsonb_build_object('sub', p_id::text, 'email', p_email, 'email_verified', true),
    'email', now(), now(), now()
  );
end;
$$;

select pg_temp.seed_user('00000000-0000-4000-a000-000000000001', 'admin@akyatph.test', 'AkyatPH Admin');
select pg_temp.seed_user('00000000-0000-4000-a000-000000000002', 'owner@summittrails.test', 'Carlo Bautista');
select pg_temp.seed_user('00000000-0000-4000-a000-000000000003', 'owner@ridgeline.test', 'Ana Dizon');
select pg_temp.seed_user('00000000-0000-4000-a000-000000000004', 'hiker@akyatph.test', 'Bea Ramirez');
select pg_temp.seed_user('00000000-0000-4000-a000-000000000005', 'hiker2@akyatph.test', 'Marco Dela Cruz');

update public.profiles set is_admin = true where id = '00000000-0000-4000-a000-000000000001';
update public.profiles
   set phone = '09171234567', emergency_contact_name = 'Paolo Ramirez', emergency_contact_phone = '09181234567'
 where id = '00000000-0000-4000-a000-000000000004';

-- ── Operator owners (operators themselves come from 01_catalog.sql) ─────────

insert into public.operator_members (operator_id, user_id, role)
values
  ('10000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002', 'owner'),
  ('10000000-0000-4000-a000-000000000002', '00000000-0000-4000-a000-000000000003', 'owner');
update public.operators set created_by = '00000000-0000-4000-a000-000000000002',
                            verified_by = '00000000-0000-4000-a000-000000000001'
 where id = '10000000-0000-4000-a000-000000000001';
update public.operators set created_by = '00000000-0000-4000-a000-000000000003'
 where id = '10000000-0000-4000-a000-000000000002';

-- ── Bookings, made through the real functions ───────────────────────────────

do $$
declare
  v_booking public.bookings;
begin
  -- Bea books two seats on the Pulag weekend and pays (mock).
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-a000-000000000004","role":"authenticated"}', true);
  v_booking := public.hold_seats(
    '40000000-0000-4000-a000-000000000001',
    '[{"full_name":"Bea Ramirez","birthdate":"1999-04-12","phone":"09171234567",
       "emergency_contact_name":"Paolo Ramirez","emergency_contact_phone":"09181234567","is_booker":true},
      {"full_name":"Paolo Ramirez","birthdate":"1997-11-03",
       "emergency_contact_name":"Liza Ramirez","emergency_contact_phone":"09191234567"}]',
    true);
  perform public.mock_pay(v_booking.id);

  -- Marco holds one seat on the Ulap day hike and hasn't paid yet.
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-a000-000000000005","role":"authenticated"}', true);
  perform public.hold_seats(
    '40000000-0000-4000-a000-000000000002',
    '[{"full_name":"Marco Dela Cruz","birthdate":"1995-06-21","emergency_contact_name":"Ella Dela Cruz",
       "emergency_contact_phone":"09201234567","is_booker":true}]',
    true);

  -- Summit Trails' owner records the LGU endorsement for the Pulag trip.
  perform set_config('request.jwt.claims',
    '{"sub":"00000000-0000-4000-a000-000000000002","role":"authenticated"}', true);
  perform public.advance_permit('40000000-0000-4000-a000-000000000001', 'pamb_pending', 'DEMO-LGU-2026-118');

  perform set_config('request.jwt.claims', '', true);
end;
$$;
