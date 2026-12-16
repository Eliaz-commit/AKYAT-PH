"use client";

import { colors } from "@akyatph/ui-tokens";
import type { Map } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { useEffect, useRef } from "react";

// OpenFreeMap: free vector tiles, no key, fine for commercial use; attribution shows on the map.
const STYLE = "https://tiles.openfreemap.org/styles/liberty";

/** Where the summit is, on a MapLibre map, with a link out for directions. */
export function TrailMap({ lat, lng, name }: { lat: number; lng: number; name: string }) {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let map: Map | undefined;
    let cancelled = false;
    // Loaded on the client only: the library needs WebGL and is large.
    void import("maplibre-gl").then((maplibregl) => {
      if (cancelled || !box.current) return;
      // v6 finds its worker next to its own file, which a bundled chunk doesn't have, so
      // point it at the matching published build (the library wraps it for cross-origin use).
      maplibregl.setWorkerUrl(
        `https://unpkg.com/maplibre-gl@${maplibregl.getVersion()}/dist/maplibre-gl-worker.mjs`,
      );
      map = new maplibregl.Map({
        container: box.current,
        style: STYLE,
        center: [lng, lat],
        zoom: 11,
        // Scrolling the page doesn't zoom the map; two fingers or Ctrl + scroll do.
        cooperativeGestures: true,
      });
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }));
      new maplibregl.Marker({ color: colors.terracotta }).setLngLat([lng, lat]).addTo(map);
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lng]);

  return (
    <section className="rounded-card border border-line bg-surface-elevated p-5">
      <h2 className="text-xl font-semibold">Where it is</h2>
      <div
        ref={box}
        className="mt-3 h-72 overflow-hidden rounded-card bg-surface-sunken"
        aria-label={`Map showing the summit of ${name}`}
      />
      <a
        href={`https://www.google.com/maps/search/?api=1&query=${lat},${lng}`}
        target="_blank"
        rel="noreferrer"
        className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
      >
        Open in Google Maps ↗
      </a>
    </section>
  );
}
