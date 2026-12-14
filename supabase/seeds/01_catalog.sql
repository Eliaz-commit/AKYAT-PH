-- Catalog data: operators, guides, trails, waypoints, and trips. No accounts.
-- Loaded by `supabase db reset`, and into the hosted dev project by `pnpm db:seed:remote`.
-- Safe to run again: existing rows are kept, and trips nobody has booked get fresh dates.
--
-- Trail figures come from PinoyMountaineer (source_url on each row). Elevation profiles and
-- waypoint heights follow each route from jump-off to summit over OpenStreetMap trails
-- (© OpenStreetMap contributors), with heights from the Copernicus 90 m DEM via Open-Meteo.
-- The DEM flattens peaks, so each profile's last stretch is lifted to the official summit
-- height. Operators, guides, permit numbers and accreditation numbers are fictional demo data.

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
   null, 'https://www.pinoymountaineer.com/?p=1294', true),
  ('30000000-0000-4000-a000-000000000005', 'mt-batulao', 'Mt. Batulao via New Trail', 'Mt. Batulao',
   'CALABARZON', 'Batangas', 'Nasugbu', 811, 4, '3', 1, '2-4',
   'Open grassland ridges with wide views of Batangas, a day hike about two hours from Manila. The New Trail rolls over a string of minor peaks: under 300 m of gain from the jump-off, but the last slopes are steep and windy.',
   extensions.st_geogfromtext('SRID=4326;POINT(120.8011 14.0408)'),
   'https://www.pinoymountaineer.com/2007/08/mt-batulao-811.html', true),
  ('30000000-0000-4000-a000-000000000006', 'mt-daraitan', 'Mt. Daraitan', 'Mt. Daraitan',
   'CALABARZON', 'Rizal', 'Tanay', 739, 4, '1-3', 1, '2.5-4',
   'Tropical forest and limestone outcrops above the Daraitan River, with the Sierra Madre and Laguna de Bay in view from the top. About 600 m of steady climbing; most groups stop at the Tinipak River rock formations on the way down.',
   extensions.st_geogfromtext('SRID=4326;POINT(121.43875 14.61347)'),
   'https://www.pinoymountaineer.com/2014/10/mt-daraitan-739.html', true)
on conflict (id) do nothing;

-- Waypoints have generated ids, so they're matched by trail and name: trails with none yet get
-- the whole list, and waypoints loaded before heights existed get theirs.
with w (trail_id, kind, name, sort_order, elevation_m, km_from_start) as (
  values
    ('30000000-0000-4000-a000-000000000001'::uuid, 'ranger_station'::public.waypoint_kind,
     'Ambangeg Ranger Station', 1, 2446, 0.0),
    ('30000000-0000-4000-a000-000000000001', 'camp', 'Grassland campsite (Camp II)', 2, 2703, 4.9),
    ('30000000-0000-4000-a000-000000000001', 'water', 'Water source near Camp II', 3, 2703, 4.9),
    ('30000000-0000-4000-a000-000000000001', 'camp', 'Saddle campsite (Camp III)', 4, 2744, 5.6),
    ('30000000-0000-4000-a000-000000000001', 'summit', 'Mt. Pulag summit', 5, 2922, 7.4),
    ('30000000-0000-4000-a000-000000000002', 'viewpoint', 'Eddet River', 1, 1307, 3.4),
    ('30000000-0000-4000-a000-000000000002', 'camp', 'Marlboro Country', 2, 2085, 5.5),
    ('30000000-0000-4000-a000-000000000002', 'summit', 'Mt. Pulag summit', 3, 2922, 8.6),
    ('30000000-0000-4000-a000-000000000003', 'jump_off', 'Brgy. Ampucao', 1, 1556, 0.0),
    ('30000000-0000-4000-a000-000000000003', 'summit', 'Mt. Ulap summit', 2, 1846, 5.1),
    ('30000000-0000-4000-a000-000000000004', 'jump_off', 'Kayapa, Nueva Vizcaya', 1, 1128, 0.0),
    ('30000000-0000-4000-a000-000000000004', 'summit', 'Mt. Ugo summit', 2, 2150, 18.8),
    ('30000000-0000-4000-a000-000000000005', 'jump_off', 'Evercrest jump-off', 1, 591, 0.0),
    ('30000000-0000-4000-a000-000000000005', 'viewpoint', 'Peak 1', 2, 610, 1.7),
    ('30000000-0000-4000-a000-000000000005', 'summit', 'Mt. Batulao summit', 3, 811, 3.4),
    ('30000000-0000-4000-a000-000000000006', 'jump_off', 'Brgy. Daraitan', 1, 174, 0.0),
    ('30000000-0000-4000-a000-000000000006', 'summit', 'Mt. Daraitan summit', 2, 739, 2.1)
),
heights as (
  update public.waypoints x
  set elevation_m = w.elevation_m, km_from_start = w.km_from_start
  from w
  where x.trail_id = w.trail_id and x.name = w.name and x.elevation_m is null
)
insert into public.waypoints (trail_id, kind, name, sort_order, elevation_m, km_from_start)
select w.trail_id, w.kind, w.name, w.sort_order, w.elevation_m, w.km_from_start
from w
where not exists (select 1 from public.waypoints x where x.trail_id = w.trail_id);

-- Elevation profiles, jump-off to summit: {"km": distance along the trail, "m": height}.
-- Only fills trails that don't have one yet.
update public.trails t
set elevation_profile = p.profile::jsonb
from (values
  ('mt-pulag-ambangeg',
   '[
     {"km":0,"m":2446},{"km":0.2,"m":2473},{"km":0.4,"m":2493},{"km":0.6,"m":2522},{"km":0.7,"m":2524},{"km":0.9,"m":2504},
     {"km":1.1,"m":2511},{"km":1.3,"m":2504},{"km":1.5,"m":2513},{"km":1.7,"m":2492},{"km":1.9,"m":2485},{"km":2,"m":2495},
     {"km":2.2,"m":2542},{"km":2.4,"m":2565},{"km":2.6,"m":2581},{"km":2.8,"m":2616},{"km":3,"m":2643},{"km":3.1,"m":2637},
     {"km":3.3,"m":2626},{"km":3.5,"m":2639},{"km":3.7,"m":2617},{"km":3.9,"m":2609},{"km":4.1,"m":2619},{"km":4.3,"m":2632},
     {"km":4.4,"m":2642},{"km":4.6,"m":2663},{"km":4.8,"m":2695},{"km":5,"m":2706},{"km":5.2,"m":2718},{"km":5.4,"m":2733},
     {"km":5.6,"m":2744},{"km":5.7,"m":2748},{"km":5.9,"m":2768},{"km":6.1,"m":2807},{"km":6.3,"m":2826},{"km":6.5,"m":2838},
     {"km":6.7,"m":2835},{"km":6.8,"m":2848},{"km":7,"m":2876},{"km":7.2,"m":2912},{"km":7.36,"m":2922}]'),
  ('mt-pulag-akiki',
   '[
     {"km":0,"m":1326},{"km":0.2,"m":1363},{"km":0.4,"m":1409},{"km":0.7,"m":1415},{"km":0.9,"m":1440},{"km":1.1,"m":1463},
     {"km":1.3,"m":1462},{"km":1.5,"m":1454},{"km":1.7,"m":1431},{"km":2,"m":1422},{"km":2.2,"m":1439},{"km":2.4,"m":1465},
     {"km":2.6,"m":1422},{"km":2.8,"m":1377},{"km":3,"m":1346},{"km":3.3,"m":1315},{"km":3.5,"m":1288},{"km":3.7,"m":1330},
     {"km":3.9,"m":1437},{"km":4.1,"m":1551},{"km":4.4,"m":1702},{"km":4.6,"m":1749},{"km":4.8,"m":1807},{"km":5,"m":1877},
     {"km":5.2,"m":1957},{"km":5.4,"m":2043},{"km":5.7,"m":2170},{"km":5.9,"m":2222},{"km":6.1,"m":2284},{"km":6.3,"m":2357},
     {"km":6.5,"m":2426},{"km":6.7,"m":2510},{"km":7,"m":2592},{"km":7.2,"m":2653},{"km":7.4,"m":2743},{"km":7.6,"m":2812},
     {"km":7.8,"m":2835},{"km":8,"m":2822},{"km":8.3,"m":2827},{"km":8.5,"m":2880},{"km":8.63,"m":2922}]'),
  ('mt-ulap',
   '[
     {"km":0,"m":1556},{"km":0.1,"m":1559},{"km":0.3,"m":1556},{"km":0.4,"m":1555},{"km":0.5,"m":1570},{"km":0.6,"m":1597},
     {"km":0.8,"m":1627},{"km":0.9,"m":1630},{"km":1,"m":1644},{"km":1.1,"m":1657},{"km":1.3,"m":1683},{"km":1.4,"m":1695},
     {"km":1.5,"m":1706},{"km":1.7,"m":1724},{"km":1.8,"m":1732},{"km":1.9,"m":1734},{"km":2,"m":1760},{"km":2.2,"m":1786},
     {"km":2.3,"m":1765},{"km":2.4,"m":1738},{"km":2.6,"m":1703},{"km":2.7,"m":1705},{"km":2.8,"m":1697},{"km":2.9,"m":1694},
     {"km":3.1,"m":1722},{"km":3.2,"m":1729},{"km":3.3,"m":1723},{"km":3.4,"m":1707},{"km":3.6,"m":1734},{"km":3.7,"m":1747},
     {"km":3.8,"m":1741},{"km":4,"m":1761},{"km":4.1,"m":1785},{"km":4.2,"m":1779},{"km":4.3,"m":1757},{"km":4.5,"m":1742},
     {"km":4.6,"m":1760},{"km":4.7,"m":1782},{"km":4.8,"m":1788},{"km":5,"m":1819},{"km":5.09,"m":1846}]'),
  ('mt-ugo-traverse',
   '[
     {"km":0,"m":1128},{"km":0.5,"m":1166},{"km":0.9,"m":1214},{"km":1.4,"m":1192},{"km":1.9,"m":1254},{"km":2.4,"m":1272},
     {"km":2.8,"m":1284},{"km":3.3,"m":1289},{"km":3.8,"m":1320},{"km":4.2,"m":1338},{"km":4.7,"m":1396},{"km":5.2,"m":1508},
     {"km":5.6,"m":1548},{"km":6.1,"m":1631},{"km":6.6,"m":1720},{"km":7.1,"m":1771},{"km":7.5,"m":1828},{"km":8,"m":1854},
     {"km":8.5,"m":1853},{"km":8.9,"m":1857},{"km":9.4,"m":1788},{"km":9.9,"m":1838},{"km":10.3,"m":1835},{"km":10.8,"m":1839},
     {"km":11.3,"m":1899},{"km":11.8,"m":1898},{"km":12.2,"m":1912},{"km":12.7,"m":1888},{"km":13.2,"m":1852},{"km":13.6,"m":1843},
     {"km":14.1,"m":1821},{"km":14.6,"m":1758},{"km":15,"m":1677},{"km":15.5,"m":1651},{"km":16,"m":1669},{"km":16.5,"m":1731},
     {"km":16.9,"m":1791},{"km":17.4,"m":1847},{"km":17.9,"m":2000},{"km":18.3,"m":2096},{"km":18.78,"m":2150}]'),
  ('mt-batulao',
   '[
     {"km":0,"m":591},{"km":0.1,"m":588},{"km":0.2,"m":585},{"km":0.3,"m":577},{"km":0.4,"m":564},{"km":0.5,"m":554},
     {"km":0.6,"m":559},{"km":0.7,"m":569},{"km":0.8,"m":584},{"km":0.9,"m":583},{"km":1,"m":595},{"km":1.1,"m":598},
     {"km":1.2,"m":613},{"km":1.3,"m":619},{"km":1.4,"m":628},{"km":1.5,"m":615},{"km":1.6,"m":610},{"km":1.7,"m":610},
     {"km":1.8,"m":610},{"km":1.9,"m":614},{"km":2,"m":618},{"km":2.1,"m":630},{"km":2.2,"m":635},{"km":2.3,"m":644},
     {"km":2.4,"m":656},{"km":2.5,"m":666},{"km":2.6,"m":663},{"km":2.7,"m":664},{"km":2.8,"m":668},{"km":2.9,"m":684},
     {"km":3,"m":712},{"km":3.1,"m":738},{"km":3.2,"m":762},{"km":3.3,"m":787},{"km":3.4,"m":811}]'),
  ('mt-daraitan',
   '[
     {"km":0,"m":174},{"km":0.1,"m":182},{"km":0.2,"m":192},{"km":0.3,"m":203},{"km":0.4,"m":212},{"km":0.5,"m":224},
     {"km":0.6,"m":235},{"km":0.7,"m":249},{"km":0.8,"m":274},{"km":0.9,"m":323},{"km":1,"m":366},{"km":1.1,"m":416},
     {"km":1.2,"m":441},{"km":1.3,"m":471},{"km":1.4,"m":507},{"km":1.5,"m":536},{"km":1.6,"m":556},{"km":1.7,"m":575},
     {"km":1.8,"m":602},{"km":1.9,"m":647},{"km":2,"m":682},{"km":2.1,"m":719},{"km":2.15,"m":739}]')
) as p (slug, profile)
where t.slug = p.slug and t.elevation_profile = '[]'::jsonb;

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
      meeting_at = excluded.meeting_at,
      -- A trip cancelled or published while testing goes back to its seed status.
      status = excluded.status
  where public.expeditions.seats_taken = 0;
