import { SHARE_SIZE, shareImage, sharePhoto } from "@/lib/share-image";

// The share picture for every page that doesn't set its own (trail pages do).
export const alt = "AkyatPH: guided climbs by verified operators in the Philippines";
export const size = SHARE_SIZE;
export const contentType = "image/png";

export default async function Image() {
  return shareImage({
    photo: await sharePhoto({ slug: "mt-pulag-ambangeg" }),
    eyebrow: "Guided climbs in the Philippines",
    title: "Find a climb. Book it. Permits tracked.",
    facts: ["Verified operators", "Live seat counts", "Permit status"],
  });
}
