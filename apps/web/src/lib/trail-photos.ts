import { supabaseUrl } from "@/lib/supabase/env";

// Photos for the seeded trails, from the Stitch designs (the same files the mobile app
// bundles). An admin-uploaded photo in the trail-photos bucket takes precedence.
const BUNDLED = new Set(["mt-pulag-ambangeg", "mt-pulag-akiki", "mt-ulap", "mt-ugo-traverse"]);

export type TrailPhotoSource = { slug: string; photo_path?: string | null };

/** The trail's photo URL, or null to show the canopy gradient instead. */
export function trailPhotoUrl(trail: TrailPhotoSource): string | null {
  if (trail.photo_path) {
    const path = trail.photo_path.split("/").map(encodeURIComponent).join("/");
    return `${supabaseUrl()}/storage/v1/object/public/trail-photos/${path}`;
  }
  return BUNDLED.has(trail.slug) ? `/trails/${trail.slug}.jpg` : null;
}
