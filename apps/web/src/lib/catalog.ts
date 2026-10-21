import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { manilaToday } from "@akyatph/schemas";
import { averageRating } from "@/components/stars";
import { createPublicClient } from "@/lib/supabase/server";

// The public catalog for Discover: published trails and the trips still open for booking.
// RLS already limits trips to verified operators.

export type TrailSummary = {
  id: string;
  slug: string;
  name: string;
  province: string;
  municipality: string | null;
  masl: number;
  difficulty: number;
  typical_days: number;
  summary: string | null;
  status: "open" | "restricted" | "closed";
  photo_path: string | null;
  /** Earliest bookable trip date (YYYY-MM-DD), if any. */
  nextTrip: string | null;
  /** Lowest price per hiker among bookable trips. */
  fromPrice: number | null;
  /** Average of the trail's visible reviews, and how many there are. */
  rating: number | null;
  reviewCount: number;
};

export type TripSummary = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  price_php: number;
  seatsLeft: number;
  capacity: number;
  meeting_point: string | null;
  meeting_at: string | null;
  inclusions: string[];
  operator: string;
  trail: { slug: string; name: string; province: string };
};

export const CATALOG_TAG = "catalog";

/** Cached for a minute or so; trail and booking pages read seats live. */
export async function getCatalog(): Promise<{ trails: TrailSummary[]; trips: TripSummary[] }> {
  "use cache";
  cacheLife("minutes");
  cacheTag(CATALOG_TAG);

  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("trails")
    .select(
      `id, slug, name, province, municipality, masl, difficulty, typical_days, summary, status, photo_path,
       expeditions (id, title, start_date, end_date, capacity, seats_taken, price_php, status,
                    meeting_point, meeting_at, inclusions, operators (name)),
       reviews (rating)`,
    )
    .eq("is_published", true)
    .order("masl", { ascending: false });
  if (error) throw error;

  const today = manilaToday();
  const trails: TrailSummary[] = [];
  const trips: TripSummary[] = [];
  for (const { expeditions, reviews, ...trail } of data) {
    const open = expeditions.filter((e) => e.status === "published" && e.start_date > today);
    trails.push({
      ...trail,
      nextTrip: open.map((e) => e.start_date).sort()[0] ?? null,
      fromPrice: open.length ? Math.min(...open.map((e) => Number(e.price_php))) : null,
      // RLS leaves out hidden reviews.
      rating: averageRating(reviews.map((r) => r.rating)),
      reviewCount: reviews.length,
    });
    for (const e of open) {
      trips.push({
        id: e.id,
        title: e.title,
        start_date: e.start_date,
        end_date: e.end_date,
        price_php: Number(e.price_php),
        seatsLeft: e.capacity - e.seats_taken,
        capacity: e.capacity,
        meeting_point: e.meeting_point,
        meeting_at: e.meeting_at,
        inclusions: e.inclusions,
        operator: e.operators?.name ?? "",
        trail: { slug: trail.slug, name: trail.name, province: trail.province },
      });
    }
  }
  trips.sort((a, b) => a.start_date.localeCompare(b.start_date));
  return { trails, trips };
}
