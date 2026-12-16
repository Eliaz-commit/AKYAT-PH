-- Plain latitude and longitude of each trail's summit, for the trail page map. PostgREST
-- returns geography as hex, so the apps read these instead. Generated, so they follow
-- `summit` when an admin moves it; readable through the existing trails select grant.

alter table public.trails
  add column summit_lat double precision
    generated always as (extensions.st_y(summit::extensions.geometry)) stored,
  add column summit_lng double precision
    generated always as (extensions.st_x(summit::extensions.geometry)) stored;
