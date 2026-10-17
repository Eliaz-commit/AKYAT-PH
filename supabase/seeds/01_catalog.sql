-- Catalog data: operators, guides, trails, waypoints, and trips. No accounts.
-- Loaded by `supabase db reset`, and into the hosted dev project by `pnpm db:seed:remote`.
-- Safe to run again: existing rows are kept, and trips nobody has booked get fresh dates.
--
-- Trail figures come from PinoyMountaineer (source_url on each row). Operators, guides,
-- permit numbers and accreditation numbers are fictional demo data.

-- ── Operators and guides ────────────────────────────────────────────────────
-- Owners are linked in 02_accounts.sql (local only).

insert into public.operators (id, name, slug, contact_email, contact_phone, dot_accreditation_no,
                              mayors_permit_no, business_registration_no, verification_status,
                              verified_at, created_by)
values
  ('10000000-0000-4000-a000-000000000001', 'Summit Trails Co.', 'summit-trails', 'hello@summittrails.test',
   '09170000001', 'DEMO-DOT-0001', 'DEMO-MP-0001', 'DEMO-DTI-0001', 'verified', now(), null),
  ('10000000-0000-4000-a000-000000000002', 'Ridgeline Treks', 'ridgeline-treks', 'hello@ridgeline.test',
   '09170000002', null, null, 'DEMO-DTI-0002', 'pending', null, null)
on conflict (id) do nothing;

insert into public.guides (id, operator_id, full_name, accreditation_no, association)
values
  ('20000000-0000-4000-a000-000000000001', '10000000-0000-4000-a000-000000000001',
   'Manuel Dapliyan', 'DEMO-GUIDE-001', 'Demo Kabayan Guides Association'),
  ('20000000-0000-4000-a000-000000000002', '10000000-0000-4000-a000-000000000001',
   'Rosa Tindaan', 'DEMO-GUIDE-002', 'Demo Kabayan Guides Association')
on conflict (id) do nothing;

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
   null, 'https://www.pinoymountaineer.com/?p=1294', true)
on conflict (id) do nothing;

-- Waypoints have generated ids, so load them only for trails that have none yet.
insert into public.waypoints (trail_id, kind, name, sort_order)
select w.trail_id::uuid, w.kind::public.waypoint_kind, w.name, w.sort_order
from (values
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
  ('30000000-0000-4000-a000-000000000004', 'summit', 'Mt. Ugo summit', 2)
) as w (trail_id, kind, name, sort_order)
where not exists (select 1 from public.waypoints x where x.trail_id = w.trail_id::uuid);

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
   '[]', array['Transportation', 'Guide fees'], null, null, 'draft')
on conflict (id) do update
  set start_date = excluded.start_date,
      end_date = excluded.end_date,
      meeting_at = excluded.meeting_at
  where public.expeditions.seats_taken = 0;
