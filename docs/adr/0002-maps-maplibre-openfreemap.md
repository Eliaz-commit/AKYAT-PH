# 0002. Trail maps use MapLibre with OpenFreeMap tiles

Status: Accepted, 2026-12-16

## Context

Phase 1 chose MapLibre with MapTiler or OpenStreetMap tiles over Google Maps, for cost at scale
and offline maps later. Trails store a `summit` point; the `route` line and waypoint locations
are empty in the seed data. The hiker app is tested in Expo Go, which can't load the native
MapLibre module.

## Decision

- Tiles come from OpenFreeMap (`tiles.openfreemap.org/styles/liberty`): free, no key, allowed for
  commercial use, with OpenStreetMap attribution on the map.
- The website uses `maplibre-gl` in a client component. Version 6 finds its worker next to its own
  file, which a bundled chunk doesn't have, so the page points `setWorkerUrl` at the matching
  published build on unpkg.
- The app shows the same map in a `react-native-webview`, with MapLibre loaded from unpkg at the
  same version. It's a still picture with an "Open in Maps" button for directions.
- `trails.summit_lat` and `summit_lng` are generated columns, so the apps read plain numbers
  instead of PostGIS hex.

## Consequences

- The map shows where the summit is, not the route. Loading route lines (from the same
  OpenStreetMap trails the elevation profiles came from) into `trails.route` would let both maps
  draw them.
- The map needs signal. An offline trail pack leaves it out; offline maps would mean a native
  MapLibre build (a development build, not Expo Go) and downloaded tile packs.
- Both maps depend on unpkg and OpenFreeMap being up. Self-hosting the MapLibre files or the
  tiles is the upgrade if either becomes a problem.
