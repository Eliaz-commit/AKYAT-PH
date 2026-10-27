import Link from "next/link";
import {
  Cloud,
  Compass,
  Flag,
  Flame,
  Lock,
  Medal,
  Mountain,
  Tent,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { badgeProgress, climbTotals, tripDays, type BadgeId } from "@akyatph/schemas";
import { SaveTrailButton } from "@/components/save-trail-button";
import { TrailPhoto } from "@/components/trail-photo";
import { place } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

const ICONS: Record<BadgeId, LucideIcon> = {
  "first-summit": Flag,
  "cloud-chaser": Cloud,
  "two-thousand": Mountain,
  "cordillera-3": Medal,
  overnighter: Tent,
  "major-climber": Flame,
  explorer: Compass,
  "trail-regular": Medal,
};

/**
 * The hiker's climbs on the account page: totals from finished trips, summit badges, and
 * the trails they saved (the same lists as Profile in the app).
 */
export async function Climbs() {
  const supabase = await createClient();
  // RLS returns only this hiker's bookings and saved trails.
  const [{ data: bookings }, { data: saved }] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        "expeditions (start_date, end_date, trails (slug, mountain, region, masl, difficulty, elevation_profile))",
      )
      .eq("status", "completed"),
    supabase
      .from("saved_trails")
      .select("trails (id, slug, name, masl, province, municipality, photo_path)")
      .order("created_at", { ascending: false }),
  ]);

  const trips = (bookings ?? []).map((b) => b.expeditions);
  const climbs = trips.map((e) => ({
    slug: e.trails.slug,
    mountain: e.trails.mountain,
    region: e.trails.region,
    masl: e.trails.masl,
    difficulty: e.trails.difficulty,
    days: tripDays(e.start_date, e.end_date),
  }));
  const totals = climbTotals(trips.map((e) => e.trails.elevation_profile));
  const badges = badgeProgress(climbs);
  const earned = badges.filter((b) => b.earned).length;
  const savedTrails = (saved ?? []).map((s) => s.trails);
  const stats = [
    { label: "Summits", value: new Set(climbs.map((c) => c.slug)).size.toLocaleString("en-PH") },
    { label: "Km climbed", value: totals.distance.toFixed(1) },
    { label: "Meters gained", value: totals.gain.toLocaleString("en-PH") },
  ];

  return (
    <>
      <section className="overflow-hidden rounded-card bg-primary text-white">
        <div className="grid grid-cols-3 divide-x divide-white/15 py-6">
          {stats.map((s) => (
            <div key={s.label} className="flex flex-col items-center gap-1 px-2 text-center">
              <span className="font-headline text-3xl font-extrabold tracking-tight">
                {s.value}
              </span>
              <span className="text-[11px] font-bold tracking-[0.08em] text-primary-soft uppercase">
                {s.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-card border border-line bg-surface-elevated p-6">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 className="text-xl font-semibold">Summit badges</h2>
          <span className="text-sm font-semibold text-terracotta">
            {earned} of {badges.length}
          </span>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {badges.map((b) => {
            const BadgeIcon = ICONS[b.id];
            return (
              <li
                key={b.id}
                title={b.goal}
                className="flex flex-col items-center gap-2 rounded-2xl p-3 text-center"
              >
                <span
                  className={`relative flex size-14 items-center justify-center rounded-full ${
                    b.earned
                      ? "bg-gradient-to-br from-[#FD6B36] to-terracotta text-white ring-4 ring-[#FFDBD0]"
                      : "bg-surface-sunken text-muted"
                  }`}
                >
                  <BadgeIcon className="size-6" aria-hidden />
                  {!b.earned && (
                    <span className="absolute -right-1 -bottom-1 flex size-5 items-center justify-center rounded-full border-2 border-surface-sunken bg-surface-elevated">
                      <Lock className="size-3" aria-hidden />
                    </span>
                  )}
                </span>
                <span className={`text-sm font-semibold ${b.earned ? "text-ink" : "text-body"}`}>
                  {b.name}
                </span>
                <span className="text-xs text-muted">
                  {b.earned ? "Earned" : `${b.have} of ${b.need} · ${b.goal}`}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="rounded-card border border-line bg-surface-elevated p-6">
        <h2 className="text-xl font-semibold">Saved trails</h2>
        {savedTrails.length === 0 ? (
          <p className="mt-2 text-sm text-muted">
            Tap <span className="font-semibold">Save trail</span> on a trail&apos;s page to keep it
            here for later.
          </p>
        ) : (
          <ul className="mt-4 flex flex-col gap-3">
            {savedTrails.map((t) => (
              <li key={t.id} className="flex items-center gap-3">
                <Link
                  href={`/trails/${t.slug}`}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-1 hover:bg-surface-sunken"
                >
                  <TrailPhoto
                    trail={t}
                    alt=""
                    sizes="64px"
                    className="size-16 shrink-0 rounded-xl"
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{t.name}</span>
                    <span className="flex items-center gap-1 truncate text-sm text-muted">
                      <TrendingUp className="size-3.5" aria-hidden />
                      {t.masl.toLocaleString("en-PH")} MASL · {place(t)}
                    </span>
                  </span>
                </Link>
                <SaveTrailButton trailId={t.id} trailName={t.name} slug={t.slug} variant="inline" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
