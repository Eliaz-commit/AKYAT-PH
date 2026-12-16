import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { HeartPulse, MapPin, MessageSquareQuote, TriangleAlert } from "lucide-react";
import { manilaToday } from "@akyatph/schemas";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { ElevationProfile, parseProfile, profileStats } from "@/components/elevation-profile";
import { SaveTrailButton } from "@/components/save-trail-button";
import { RatingSummary, Stars, averageRating } from "@/components/stars";
import { TrailMap } from "@/components/trail-map";
import { TrailPhoto } from "@/components/trail-photo";
import { formatDate, place } from "@/lib/format";
import { WAYPOINT_LABEL } from "@/lib/itinerary";
import { createPublicClient } from "@/lib/supabase/server";
import { TripPicker, type OperatorRating } from "./trip-picker";

export async function generateMetadata({ params }: PageProps<"/trails/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const { data } = await createPublicClient()
    .from("trails")
    .select("name, summary, province")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  if (!data) return { title: "Trail" };
  const description =
    data.summary ??
    `Book a guided climb of ${data.name} in ${data.province} with a verified operator.`;
  // A page's openGraph replaces the root layout's whole, so the site details repeat here.
  // The share picture comes from opengraph-image.tsx next to this page.
  return {
    title: data.name,
    description,
    alternates: { canonical: `/trails/${slug}` },
    openGraph: {
      type: "website",
      siteName: "AkyatPH",
      locale: "en_PH",
      url: `/trails/${slug}`,
      title: `${data.name} · AkyatPH`,
      description,
    },
  };
}

export default function TrailPage({ params }: PageProps<"/trails/[slug]">) {
  return (
    <Suspense fallback={<TrailSkeleton />}>
      <Trail params={params} />
    </Suspense>
  );
}

// Seats change by the minute, so this page reads them live rather than from the cache.
async function load(slug: string) {
  const supabase = createPublicClient();
  const { data: trail } = await supabase
    .from("trails")
    .select(
      `id, slug, name, mountain, province, municipality, masl, difficulty, trail_class, typical_days,
       hours_to_summit, summary, status, source_url, elevation_profile, photo_path, summit_lat, summit_lng,
       waypoints (id, kind, name, sort_order, elevation_m, km_from_start)`,
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .order("sort_order", { referencedTable: "waypoints" })
    .maybeSingle();
  if (!trail) return null;

  const { data: trips } = await supabase
    .from("expeditions")
    .select(
      "id, title, start_date, end_date, capacity, seats_taken, price_php, inclusions, itinerary, meeting_point, meeting_at, operator_id, operators (name)",
    )
    .eq("trail_id", trail.id)
    .eq("status", "published")
    .gt("start_date", manilaToday())
    .order("start_date");
  const operatorIds = [...new Set((trips ?? []).map((t) => t.operator_id))];
  // RLS leaves out hidden reviews for the public.
  const [{ data: reviews }, { data: operatorReviews }] = await Promise.all([
    supabase
      .from("reviews")
      .select(
        "id, rating, body, author_name, operator_reply, created_at, expeditions (title, start_date), operators (name)",
      )
      .eq("trail_id", trail.id)
      .order("created_at", { ascending: false })
      .limit(20),
    operatorIds.length
      ? supabase.from("reviews").select("operator_id, rating").in("operator_id", operatorIds)
      : Promise.resolve({ data: [] as { operator_id: string; rating: number }[] }),
  ]);
  const ratings: Record<string, OperatorRating> = {};
  for (const id of operatorIds) {
    const mine = (operatorReviews ?? []).filter((r) => r.operator_id === id).map((r) => r.rating);
    ratings[id] = { rating: averageRating(mine), count: mine.length };
  }
  // The list shows the newest 20; the average counts every review.
  const { data: trailRatings } = await supabase
    .from("reviews")
    .select("rating")
    .eq("trail_id", trail.id);
  const allRatings = (trailRatings ?? []).map((r) => r.rating);
  const trailRating: OperatorRating = {
    rating: averageRating(allRatings),
    count: allRatings.length,
  };
  return { trail, trips: trips ?? [], reviews: reviews ?? [], ratings, trailRating };
}

async function Trail({ params }: Pick<PageProps<"/trails/[slug]">, "params">) {
  const { slug } = await params;
  const data = await load(slug);
  if (!data) notFound();
  const { trail, trips, reviews, ratings, trailRating } = data;

  const profile = parseProfile(trail.elevation_profile);
  const climb = profile.length ? profileStats(profile) : null;
  const stats = [
    { label: "Elevation", value: `${trail.masl.toLocaleString("en-PH")} MASL` },
    ...(climb
      ? [{ label: "Elevation gain", value: `+${climb.gain.toLocaleString("en-PH")} m` }]
      : []),
    {
      label: "Duration",
      value: trail.typical_days === 1 ? "Day hike" : `${trail.typical_days} days`,
    },
    ...(climb || trail.hours_to_summit
      ? [
          {
            label: "To summit",
            value: [
              climb ? `${climb.km.toFixed(1)} km` : null,
              trail.hours_to_summit ? `${trail.hours_to_summit} hrs` : null,
            ]
              .filter(Boolean)
              .join(" · "),
          },
        ]
      : []),
    ...(trail.trail_class ? [{ label: "Trail class", value: trail.trail_class }] : []),
  ];

  return (
    <main className="pb-28 lg:pb-16">
      <TrailPhoto
        trail={trail}
        alt={trail.name}
        sizes="100vw"
        priority
        scrim
        className="h-[340px] md:h-[420px]"
      >
        <div className="absolute inset-x-0 bottom-0">
          <div className="mx-auto w-full max-w-6xl px-4 pb-8 md:px-8">
            <span className="inline-flex rounded-full bg-terracotta px-3 py-1 text-xs font-bold text-white">
              {trail.typical_days === 1 ? "Day hike" : `${trail.typical_days}-day climb`}
            </span>
            <h1 className="mt-3 text-4xl font-extrabold tracking-tight text-white md:text-5xl">
              {trail.name}
            </h1>
            <p className="mt-2 flex items-center gap-1.5 text-white/90">
              <MapPin className="size-4" aria-hidden />
              {place(trail)} · {trail.masl.toLocaleString("en-PH")} MASL
            </p>
            <div className="mt-4">
              <SaveTrailButton trailId={trail.id} trailName={trail.name} slug={trail.slug} />
            </div>
          </div>
        </div>
      </TrailPhoto>

      <div className="mx-auto w-full max-w-6xl px-4 pt-8 md:px-8">
        <TripPicker
          ratings={ratings}
          after={<Reviews reviews={reviews} summary={trailRating} />}
          trips={trips.map((t) => ({
            id: t.id,
            title: t.title,
            start_date: t.start_date,
            end_date: t.end_date,
            capacity: t.capacity,
            seats_taken: t.seats_taken,
            price_php: Number(t.price_php),
            inclusions: t.inclusions,
            itinerary: t.itinerary,
            meeting_point: t.meeting_point,
            meeting_at: t.meeting_at,
            operator: t.operators?.name ?? "",
            operatorId: t.operator_id,
          }))}
        >
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-line bg-surface-elevated px-3.5 py-2.5">
              <dt className="text-[11px] font-bold tracking-[0.06em] text-muted uppercase">
                Difficulty
              </dt>
              <dd className="mt-1">
                <DifficultyBadge level={trail.difficulty} />
              </dd>
            </div>
            {stats.map((s) => (
              <div
                key={s.label}
                className="rounded-xl border border-line bg-surface-elevated px-3.5 py-2.5"
              >
                <dt className="text-[11px] font-bold tracking-[0.06em] text-muted uppercase">
                  {s.label}
                </dt>
                <dd className="mt-0.5 font-semibold text-ink">{s.value}</dd>
              </div>
            ))}
          </dl>

          {trail.status !== "open" && (
            <Notice
              tone="warning"
              title={trail.status === "closed" ? "Trail closed" : "Trail restricted"}
            >
              Check with the operator before booking. Parks close trails for weather,
              rehabilitation, or fire risk.
            </Notice>
          )}
          <Notice tone="danger" title="Medical certificate required">
            Every hiker needs a fit-to-climb certificate before the climb. Upload it from your
            booking once you&apos;ve booked.
          </Notice>

          {trail.summary && (
            <section className="rounded-card border border-line bg-surface-elevated p-5">
              <h2 className="text-xl font-semibold">About this trail</h2>
              <p className="mt-2 text-body">{trail.summary}</p>
              {trail.source_url && (
                <a
                  href={trail.source_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                >
                  Trail facts from PinoyMountaineer ↗
                </a>
              )}
            </section>
          )}

          {profile.length > 0 && <ElevationProfile points={profile} stops={trail.waypoints} />}

          {trail.waypoints.length > 0 && (
            <section className="rounded-card border border-line bg-surface-elevated p-5">
              <h2 className="text-xl font-semibold">On the trail</h2>
              <ol className="mt-4 flex flex-col">
                {trail.waypoints.map((w, i) => {
                  const summit = w.kind === "summit";
                  const last = i === trail.waypoints.length - 1;
                  return (
                    <li key={w.id} className="flex gap-3">
                      <span className="flex flex-col items-center">
                        <span
                          className={`mt-1 size-3.5 shrink-0 rounded-full border-2 ${
                            summit
                              ? "border-terracotta bg-terracotta"
                              : "border-primary bg-primary-soft"
                          }`}
                          aria-hidden
                        />
                        {!last && <span className="w-0.5 flex-1 bg-primary-soft" aria-hidden />}
                      </span>
                      <span className="pb-4">
                        <span className="block font-semibold text-ink">{w.name}</span>
                        <span className={`text-sm ${summit ? "text-terracotta" : "text-muted"}`}>
                          {[
                            i === 0 ? `Start · ${WAYPOINT_LABEL[w.kind]}` : WAYPOINT_LABEL[w.kind],
                            w.km_from_start ? `${Number(w.km_from_start).toFixed(1)} km` : null,
                            w.elevation_m !== null
                              ? `${w.elevation_m.toLocaleString("en-PH")} m`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ol>
            </section>
          )}

          {trail.summit_lat !== null && trail.summit_lng !== null && (
            <TrailMap lat={trail.summit_lat} lng={trail.summit_lng} name={trail.name} />
          )}
        </TripPicker>
      </div>
    </main>
  );
}

function Notice({
  tone,
  title,
  children,
}: {
  tone: "warning" | "danger";
  title: string;
  children: ReactNode;
}) {
  const Icon = tone === "danger" ? HeartPulse : TriangleAlert;
  return (
    <div
      className={`flex gap-3 rounded-card border p-4 ${
        tone === "danger"
          ? "border-red-200 bg-red-50 text-danger"
          : "border-amber-border bg-amber-soft text-amber-text"
      }`}
    >
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-sm">{children}</p>
      </div>
    </div>
  );
}

type ReviewRow = {
  id: string;
  rating: number;
  body: string | null;
  author_name: string;
  operator_reply: string | null;
  created_at: string;
  expeditions: { title: string; start_date: string } | null;
  operators: { name: string } | null;
};

/** Reviews from hikers who went, newest first. */
function Reviews({ reviews, summary }: { reviews: ReviewRow[]; summary: OperatorRating }) {
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-bold tracking-tight">Reviews</h2>
        <RatingSummary rating={summary.rating} count={summary.count} />
      </div>
      {reviews.length === 0 ? (
        <div className="mt-4 flex gap-4 rounded-card border border-dashed border-line-strong bg-surface-elevated p-5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-soft text-amber-text">
            <MessageSquareQuote className="size-5" aria-hidden />
          </span>
          <div>
            <p className="font-semibold text-ink">No reviews yet</p>
            <p className="mt-1 text-sm text-muted">
              Only hikers who climbed this trail with AkyatPH can review it, so every review here
              comes from a real trip.
            </p>
          </div>
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {reviews.map((r) => (
            <li key={r.id} className="rounded-card border border-line bg-surface-elevated p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Stars rating={r.rating} />
                <span className="text-xs text-muted">{formatDate(r.created_at.slice(0, 10))}</span>
              </div>
              {r.body && <p className="mt-2 text-body">{r.body}</p>}
              <p className="mt-2 text-sm text-muted">
                <span className="font-semibold text-ink">{r.author_name}</span>
                {r.expeditions
                  ? ` · ${r.expeditions.title}, ${formatDate(r.expeditions.start_date)}`
                  : ""}
                {r.operators ? ` · with ${r.operators.name}` : ""}
              </p>
              {r.operator_reply && (
                <div className="mt-3 rounded-xl bg-surface p-3 text-sm">
                  <p className="font-semibold text-ink">
                    Reply from {r.operators?.name ?? "the operator"}
                  </p>
                  <p className="mt-0.5 text-body">{r.operator_reply}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TrailSkeleton() {
  return (
    <main aria-busy>
      <div className="h-[340px] skeleton bg-surface-sunken md:h-[420px]" />
      <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 pt-8 md:px-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="h-96 skeleton rounded-card bg-surface-sunken" />
        <div className="hidden h-56 skeleton rounded-card bg-surface-sunken lg:block" />
      </div>
    </main>
  );
}
