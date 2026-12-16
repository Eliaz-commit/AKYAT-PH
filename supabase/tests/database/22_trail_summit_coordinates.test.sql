-- summit_lat and summit_lng follow the summit point and are public on published trails.

begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.trails (id, slug, name, mountain, region, province, masl, difficulty, is_published, summit)
values ('f7200000-0000-4000-a000-000000000001', 'map-trail', 'Map Trail', 'Mt. Map', 'CAR', 'Benguet',
        2922, 3, true, extensions.st_geogfromtext('SRID=4326;POINT(120.88876 16.58704)'));

set local role anon;
select is((select round(summit_lat::numeric, 5) from public.trails where slug = 'map-trail'), 16.58704::numeric,
  'anyone reads the summit latitude');
select is((select round(summit_lng::numeric, 5) from public.trails where slug = 'map-trail'), 120.88876::numeric,
  'anyone reads the summit longitude');
reset role;

update public.trails set summit = extensions.st_geogfromtext('SRID=4326;POINT(121.0 16.0)')
where slug = 'map-trail';
select is((select summit_lat from public.trails where slug = 'map-trail'), 16.0::double precision,
  'moving the summit moves the coordinates');

update public.trails set summit = null where slug = 'map-trail';
select is((select summit_lng from public.trails where slug = 'map-trail'), null,
  'no summit, no coordinates');

select * from finish();
rollback;
