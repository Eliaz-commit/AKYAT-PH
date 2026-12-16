import { manilaToday } from '@akyatph/schemas';

import { averageRating } from '@/components/stars';
import { must } from '@/hooks/use-loader';
import { supabase } from './supabase';

export type Rating = { rating: number | null; count: number };
export type TrailData = NonNullable<Awaited<ReturnType<typeof fetchTrail>>>;
export type Review = TrailData['reviews'][number];

/**
 * Everything a trail's page shows: the trail and its stops, upcoming trips with their
 * itineraries, the newest reviews, and ratings for the trail and each trip's operator.
 */
export async function fetchTrail(slug: string) {
  const trail = must(
    await supabase
      .from('trails')
      .select(
        'id, slug, name, mountain, province, municipality, masl, difficulty, trail_class, typical_days, hours_to_summit, summary, status, source_url, elevation_profile, photo_path, summit_lat, summit_lng, waypoints(id, kind, name, sort_order, elevation_m, km_from_start)',
      )
      .eq('slug', slug)
      .order('sort_order', { referencedTable: 'waypoints' })
      .maybeSingle(),
  );
  if (!trail) return null;

  const trips = must(
    await supabase
      .from('expeditions')
      .select(
        'id, title, start_date, end_date, capacity, seats_taken, price_php, inclusions, itinerary, meeting_point, meeting_at, operator_id, operator:operators(name)',
      )
      .eq('trail_id', trail.id)
      .eq('status', 'published')
      .gt('start_date', manilaToday())
      .order('start_date'),
  );

  // RLS leaves out hidden reviews. The list shows the newest 20; averages count them all.
  const operatorIds = [...new Set((trips ?? []).map((t) => t.operator_id))];
  const [reviews, trailRatings, operatorRatings] = await Promise.all([
    supabase
      .from('reviews')
      .select(
        'id, rating, body, author_name, operator_reply, created_at, expedition:expeditions(title, start_date), operator:operators(name)',
      )
      .eq('trail_id', trail.id)
      .order('created_at', { ascending: false })
      .limit(20)
      .then(must),
    supabase.from('reviews').select('rating').eq('trail_id', trail.id).then(must),
    operatorIds.length
      ? supabase
          .from('reviews')
          .select('operator_id, rating')
          .in('operator_id', operatorIds)
          .then(must)
      : [],
  ]);
  const ratingOf = (ratings: { rating: number }[]): Rating => ({
    rating: averageRating(ratings.map((r) => r.rating)),
    count: ratings.length,
  });
  const operatorRating: Record<string, Rating> = {};
  for (const id of operatorIds) {
    operatorRating[id] = ratingOf((operatorRatings ?? []).filter((r) => r.operator_id === id));
  }
  return {
    trail,
    trips: trips ?? [],
    reviews: reviews ?? [],
    trailRating: ratingOf(trailRatings ?? []),
    operatorRating,
  };
}
