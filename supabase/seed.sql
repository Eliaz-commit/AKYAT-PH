-- Local development data. Loaded by `supabase db reset`. Never run against production.
--
-- Test accounts (password: see "Local test accounts" in README.md):
--   admin@akyatph.test        platform admin
--   owner@summittrails.test   owner, Summit Trails Co. (verified operator)
--   owner@ridgeline.test      owner, Ridgeline Treks (pending verification)
--   hiker@akyatph.test        hiker with a confirmed Pulag booking
--   hiker2@akyatph.test       hiker with a held Ulap booking
--
-- Trail figures come from PinoyMountaineer (source_url on each row). Operators, guides,
-- permit numbers and accreditation numbers are fictional demo data.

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

-- ── Operators and guides ────────────────────────────────────────────────────

insert into public.operators (id, name, slug, contact_email, contact_phone, dot_accreditation_no,
                              mayors_permit_no, business_registration_no, verification_status,
                              verified_at, verified_by, created_by)
values
  ('10000000-0000-4000-a000-000000000001', 'Summit Trails Co.', 'summit-trails', 'hello@summittrails.test',
   '09170000001', 'DEMO-DOT-0001', 'DEMO-MP-0001', 'DEMO-DTI-0001', 'verified',
   now(), '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002'),
  ('10000000-0000-4000-a000-000000000002', 'Ridgeline Treks', 'ridgeline-treks', 'hello@ridgeline.test',
   '09170000002', null, null, 'DEMO-DTI-0002', 'pending',
   null, null, '00000000-0000-4000-a000-000000000003');

insert into public.guides (id, operator_id, full_name, accreditation_no, association)
values
  ('20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001',
   'Manuel Dapliyan', 'DEMO-GUIDE-001', 'Demo Kabayan Guides Association'),
  ('20000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000001',
   'Rosa Tindaan', 'DEMO-GUIDE-002', 'Demo Kabayan Guides Association');

-- ── Trails ──────────────────────────────────────────────────────────────────

insert into public.trails (id, slug, name, mountain, region, province, municipality, masl, difficulty,
                           trail_class, typical_days, hours_to_summit, summary, summit, source_url, is_published)
values
  ('30000000-0000-4000-a000-000000000001', 'mt-pulag-ambangeg', 'Mt. Pulag via Ambangeg', 'Mt. Pulag',
   'CAR', 'Benguet', 'Bokod', 2922, 3, '1-2', 2, '4-5',
   'The gentlest route up Luzon''s highest peak: pine forest, then dwarf bamboo grassland and a sea of clouds at sunrise. Starts at the Ambangeg Ranger Station. Nights can drop below freezing from December to February.',
   extensions.st_geogfromtext('SRID=4326;POINT(120.8875 16.5828)'),
   'https://www.pinoymountaineer.com/2007/09/mt-pulag-2922.html', true),
  ('30000000-0000-4000-a000-000000000002', 'mt-pulag-akiki', 'Mt. Pulag via Akiki', 'Mt. Pulag',
   'CAR', 'Benguet', 'Kabayan', 2922, 7, '3', 3, '10-11',
   'Nicknamed the "Killer Trail" for its steep climbs: Eddet River, the pine slopes of Marlboro Country, then mossy forest before the summit grassland.',
   extensions.st_geogfromtext('SRID=4326;POINT(120.8875 16.5828)'),
   'https://www.pinoymountaineer.com/?p=1275', true),
  ('30000000-0000-4000-a000-000000000003', 'mt-ulap', 'Mt. Ulap Eco-Trail', 'Mt. Ulap',
   'CAR', 'Benguet', 'Itogon', 1846, 3, '1-3', 1, '2-3',
   'Grassland and pine ridges with views of the Cordilleras and old burial caves. A day hike about 40 minutes from Baguio: in at Brgy. Ampucao, out at Brgy. Sta. Fe.',
   extensions.st_geogfromtext('SRID=4326;POINT(120.6312 16.2904)'),
   'https://www.pinoymountaineer.com/?p=7801', true),
  ('30000000-0000-4000-a000-000000000004', 'mt-ugo-traverse', 'Mt. Ugo Traverse', 'Mt. Ugo',
   'CAR', 'Benguet', 'Itogon', 2150, 5, '1-3', 2, '9-10',
   'Pine forest and ridgeline walking from Kayapa, Nueva Vizcaya, down to Brgy. Tinongdan in Itogon.',
   null, 'https://www.pinoymountaineer.com/?p=1294', true);

insert into public.waypoints (trail_id, kind, name, sort_order)
values
  ('30000000-0000-4000-a000-000000000001', 'ranger_station', 'Ambangeg Ranger Station', 1),
  ('30000000-0000-4000-a000-000000000001', 'camp', 'Grassland campsite (Camp II)', 2),
  ('30000000-0000-4000-a000-000000000001', 'water', 'Water source near Camp II', 3),
  ('30000000-0000-4000-a000-000000000001', 'camp', 'Saddle campsite (Camp III)', 4),
  ('30000000-0000-4000-a000-000000000001', 'summit', 'Mt. Pulag summit', 5),
  ('30000000-0000-4000-a000-000000000002', 'viewpoint', 'Eddet River', 1),
  ('30000000-0000-4000-a000-000000000002', 'camp', 'Marlboro Country', 2),
  ('30000000-0000-4000-a000-000000000002', 'summit', 'Mt. Pulag summit', 3),
  ('30000000-0000-4000-a000-000000000003', 'jump_off', 'Brgy. Ampucao', 1),
  ('30000000-0000-4000-a000-000000000003', 'summit', 'Mt. Ulap summit', 2),
  ('30000000-0000-4000-a000-000000000004', 'jump_off', 'Kayapa, Nueva Vizcaya', 1),
  ('30000000-0000-4000-a000-000000000004', 'summit', 'Mt. Ugo summit', 2);

-- ── Expeditions (dates relative to today, so the seed never goes stale) ─────

insert into public.expeditions (id, trail_id, operator_id, title, start_date, end_date, capacity,
                                min_participants, price_php, itinerary, inclusions, meeting_point,
                                meeting_at, status)
values
  ('40000000-0000-4000-a000-000000000001', '30000000-0000-4000-a000-000000000001',
   '10000000-0000-4000-a000-000000000001', 'Mt. Pulag Sea of Clouds Weekend',
   public.manila_today() + 16, public.manila_today() + 17, 20, 8, 5500,
   '[{"day":1,"time":"04:00","activity":"Arrive at Ambangeg Ranger Station"},
     {"day":1,"time":"05:00","activity":"Pre-climb orientation"},
     {"day":1,"time":"07:00","activity":"Start trek"},
     {"day":2,"time":"03:00","activity":"Summit push for sunrise"},
     {"day":2,"time":"10:00","activity":"Descent"}]',
   array['Transportation', 'Permits and environmental fees', 'Guide fees', 'Three meals'],
   'Victory Liner Pasay terminal',
   ((public.manila_today() + 15)::timestamp + time '21:00') at time zone 'Asia/Manila',
   'published'),
  ('40000000-0000-4000-a000-000000000002', '30000000-0000-4000-a000-000000000003',
   '10000000-0000-4000-a000-000000000001', 'Mt. Ulap Day Hike from Baguio',
   public.manila_today() + 9, public.manila_today() + 9, 15, 5, 1800,
   '[{"day":1,"time":"05:00","activity":"Jeepney from Baguio to Ampucao"},
     {"day":1,"time":"06:30","activity":"Start trek"},
     {"day":1,"time":"14:00","activity":"Exit at Sta. Fe"}]',
   array['Transportation from Baguio', 'Guide fees', 'Lunch'],
   'Burnham Park, Baguio City',
   ((public.manila_today() + 9)::timestamp + time '04:30') at time zone 'Asia/Manila',
   'published'),
  ('40000000-0000-4000-a000-000000000003', '30000000-0000-4000-a000-000000000002',
   '10000000-0000-4000-a000-000000000001', 'Akiki Killer Trail Challenge',
   public.manila_today() + 30, public.manila_today() + 32, 10, 4, 7800,
   '[]', array['Transportation', 'Permits and environmental fees', 'Guide fees'],
   null, null, 'draft'),
  ('40000000-0000-4000-a000-000000000004', '30000000-0000-4000-a000-000000000004',
   '10000000-0000-4000-a000-000000000002', 'Ugo Traverse Long Weekend',
   public.manila_today() + 23, public.manila_today() + 24, 12, 4, 4200,
   '[]', array['Transportation', 'Guide fees'], null, null, 'draft');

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
