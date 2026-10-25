import { difficultyBand } from "@akyatph/ui-tokens";
import { getCatalog } from "@/lib/catalog";
import { place } from "@/lib/format";
import { SHARE_SIZE, shareImage, sharePhoto } from "@/lib/share-image";

// The picture shown when someone shares a trail link: its photo, name, and the basics.
// Reads the cached catalog, so it's quick and never shows an unpublished trail.
export const alt = "A trail on AkyatPH";
export const size = SHARE_SIZE;
export const contentType = "image/png";

const BAND_LABEL = { minor: "Minor", moderate: "Moderate", major: "Major" } as const;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { trails } = await getCatalog();
  const trail = trails.find((t) => t.slug === slug);
  if (!trail) {
    return shareImage({
      photo: null,
      eyebrow: "Guided climbs in the Philippines",
      title: "Find your next climb on AkyatPH",
      facts: [],
    });
  }
  return shareImage({
    photo: await sharePhoto(trail),
    eyebrow: place(trail),
    title: trail.name,
    facts: [
      `${trail.masl.toLocaleString("en-PH")} MASL`,
      `${BAND_LABEL[difficultyBand(trail.difficulty)]} ${trail.difficulty}/9`,
      trail.typical_days > 1 ? `${trail.typical_days} days` : "Day hike",
    ],
  });
}
