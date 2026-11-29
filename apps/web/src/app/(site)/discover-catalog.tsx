"use client";

import Link from "next/link";
import { useState } from "react";
import {
  BadgeCheck,
  CalendarClock,
  ClipboardCheck,
  Map as MapIcon,
  MapPin,
  Mountain,
  Search,
  ShieldCheck,
  Ticket,
  X,
} from "lucide-react";
import { difficultyBand } from "@akyatph/ui-tokens";
import { SeatsBadge } from "@/components/seats-badge";
import { TrailCard } from "@/components/trail-card";
import type { TrailSummary, TripSummary } from "@/lib/catalog";
import { peso, plural, tripLabel } from "@/lib/format";

// Filters match the mobile app's Discover: search, province, difficulty band, summit height.

type Band = "minor" | "moderate" | "major";
const BANDS: { key: Band; label: string }[] = [
  { key: "minor", label: "Minor 1–3 (beginner day hikes)" },
  { key: "moderate", label: "Moderate 4–6 (overnight treks)" },
  { key: "major", label: "Major 7–9 (multi-day climbs)" },
];

const HEIGHTS = {
  low: { label: "Under 1,000 m", min: 0, max: 1000 },
  mid: { label: "1,000–2,000 m", min: 1000, max: 2000 },
  high: { label: "2,000 m+", min: 2000, max: Infinity },
} as const;
type Height = keyof typeof HEIGHTS;

/** Provinces in the catalog, the busiest first. */
function provincesOf(trails: TrailSummary[]): string[] {
  const counts = new Map<string, number>();
  for (const t of trails) counts.set(t.province, (counts.get(t.province) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([p]) => p);
}

// Short claims the product keeps; the "Why AkyatPH" section spells each one out.
const TRUST = [
  { icon: BadgeCheck, label: "Verified operators" },
  { icon: ClipboardCheck, label: "Permit tracked live" },
  { icon: Ticket, label: "Seats never overbooked" },
  { icon: ShieldCheck, label: "Medical files kept private" },
];

const selectClass =
  "h-12 w-full appearance-none rounded-xl border border-input bg-white px-3 text-body outline-none focus:border-primary focus:ring-3 focus:ring-primary/15";

export function DiscoverCatalog({
  trails,
  trips,
}: {
  trails: TrailSummary[];
  trips: TripSummary[];
}) {
  const [query, setQuery] = useState("");
  const [province, setProvince] = useState("");
  const [band, setBand] = useState<Band | "">("");
  const [height, setHeight] = useState<Height | null>(null);

  const provinces = provincesOf(trails);
  const q = query.trim().toLowerCase();
  const shown = trails.filter(
    (t) =>
      (!band || difficultyBand(t.difficulty) === band) &&
      (!province || t.province === province) &&
      (!height || (t.masl >= HEIGHTS[height].min && t.masl < HEIGHTS[height].max)) &&
      (!q || `${t.name} ${t.province} ${t.municipality ?? ""}`.toLowerCase().includes(q)),
  );
  const shownSlugs = new Set(shown.map((t) => t.slug));
  const departures = trips.filter((t) => shownSlugs.has(t.trail.slug)).slice(0, 8);
  const filtered = Boolean(q || province || band || height);
  const clear = () => {
    setQuery("");
    setProvince("");
    setBand("");
    setHeight(null);
  };

  return (
    <>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          document.getElementById("trails")?.scrollIntoView();
        }}
        className="relative z-10 -mt-10 grid w-full grid-cols-2 gap-3 rounded-sheet border border-line bg-surface-elevated p-4 shadow-raised md:-mt-12 md:grid-cols-[1.4fr_1fr_1fr_auto] md:p-5"
      >
        <label className="col-span-2 flex flex-col gap-1.5 md:col-span-1">
          <span className="flex items-center gap-1.5 text-xs font-bold tracking-[0.06em] text-muted uppercase">
            <MapPin className="size-3.5" aria-hidden /> Destination
          </span>
          <span className="relative">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Where do you want to summit?"
              className={`${selectClass} pr-9`}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-muted hover:text-body"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </span>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="flex items-center gap-1.5 text-xs font-bold tracking-[0.06em] text-muted uppercase">
            <MapIcon className="size-3.5" aria-hidden /> Province
          </span>
          <select
            value={province}
            onChange={(e) => setProvince(e.target.value)}
            className={selectClass}
          >
            <option value="">Anywhere</option>
            {provinces.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="flex items-center gap-1.5 text-xs font-bold tracking-[0.06em] text-muted uppercase">
            <Mountain className="size-3.5" aria-hidden /> Difficulty
          </span>
          <select
            value={band}
            onChange={(e) => setBand(e.target.value as Band | "")}
            className={selectClass}
          >
            <option value="">All grades</option>
            {BANDS.map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="press col-span-2 flex h-12 items-center justify-center gap-2 self-end rounded-xl bg-terracotta px-6 font-semibold text-white hover:bg-terracotta-hover md:col-span-1"
        >
          <Search className="size-4" aria-hidden />
          Find trails
        </button>
        <div className="col-span-2 flex flex-wrap items-center gap-2 md:col-span-4">
          <span className="text-xs font-semibold text-muted">Summit height:</span>
          {(Object.keys(HEIGHTS) as Height[]).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={height === key}
              onClick={() => setHeight(height === key ? null : key)}
              className={`min-h-8 rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                height === key
                  ? "border-primary bg-primary text-white"
                  : "border-line-strong text-body hover:border-primary hover:text-primary"
              }`}
            >
              {HEIGHTS[key].label}
            </button>
          ))}
          {filtered && (
            <button
              type="button"
              onClick={clear}
              className="ml-auto text-xs font-semibold text-terracotta hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </form>

      <ul
        className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 md:grid-cols-4"
        aria-label="Why book here"
      >
        {TRUST.map((t) => (
          <li key={t.label} className="flex items-center gap-2.5 text-sm">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <t.icon className="size-4" aria-hidden />
            </span>
            <span className="leading-tight font-semibold text-ink">{t.label}</span>
          </li>
        ))}
      </ul>

      <section id="trails" className="scroll-mt-6 pt-14">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">Trails</p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight">
              {filtered ? `${plural(shown.length, "trail")} match` : "Summits you can book"}
            </h2>
          </div>
          <p className="max-w-md text-sm text-muted">
            Every trip is run by a tour operator AkyatPH has verified, with its permit tracked from
            LGU endorsement to cleared.
          </p>
        </div>
        {shown.length === 0 ? (
          <div className="mt-8 rounded-card border border-dashed border-line-strong px-6 py-12 text-center">
            <p className="font-semibold text-ink">No trails match those filters</p>
            <button
              type="button"
              onClick={clear}
              className="mt-2 text-sm font-semibold text-primary hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((trail, i) => (
              <TrailCard key={trail.id} trail={trail} index={i} />
            ))}
          </div>
        )}
      </section>

      <section className="pt-16">
        <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">Departures</p>
        <h2 className="mt-1 text-3xl font-bold tracking-tight">Upcoming trips</h2>
        <p className="mt-1 text-muted">
          Seats are held for you while you pay, so a trip can&apos;t be overbooked.
        </p>
        {departures.length === 0 ? (
          <div className="mt-6 flex flex-col items-start gap-4 rounded-card border border-dashed border-line-strong bg-surface-elevated p-6 sm:flex-row sm:items-center">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <CalendarClock className="size-6" aria-hidden />
            </span>
            <div className="flex-1">
              <p className="font-semibold text-ink">
                {filtered ? "No trips on these trails yet" : "New departures are on the way"}
              </p>
              <p className="mt-1 text-sm text-muted">
                Verified operators post trips once their permits are lined up. Open a trail to see
                what the climb takes and what to prepare.
              </p>
            </div>
            {filtered ? (
              <button
                type="button"
                onClick={clear}
                className="press rounded-full border-[1.5px] border-line-strong px-4 py-2 text-sm font-semibold hover:bg-surface-sunken"
              >
                Clear filters
              </button>
            ) : (
              <a
                href="#trails"
                className="press rounded-full border-[1.5px] border-line-strong px-4 py-2 text-sm font-semibold hover:bg-surface-sunken"
              >
                Browse trails
              </a>
            )}
          </div>
        ) : (
          <ul className="mt-6 divide-y divide-line overflow-hidden rounded-card border border-line bg-surface-elevated">
            {departures.map((trip) => (
              <li key={trip.id} className="flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-4">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-xs font-bold tracking-[0.04em] text-terracotta uppercase">
                    {tripLabel(trip.start_date, trip.end_date)}
                  </p>
                  <Link
                    href={`/trails/${trip.trail.slug}`}
                    className="font-semibold text-ink hover:text-primary"
                  >
                    {trip.title}
                  </Link>
                  <p className="text-sm text-muted">{trip.trail.province}</p>
                </div>
                <p className="flex basis-44 items-center gap-1.5 text-sm font-semibold text-body">
                  <BadgeCheck
                    className="size-4 shrink-0 text-primary"
                    aria-label="Verified operator"
                  />
                  {trip.operator}
                </p>
                <div className="basis-36">
                  <SeatsBadge left={trip.seatsLeft} />
                </div>
                <p className="basis-24 text-right font-headline text-lg font-bold text-ink">
                  {peso(trip.price_php)}
                  <span className="block text-[11px] font-normal text-muted">per hiker</span>
                </p>
                {trip.seatsLeft > 0 ? (
                  <Link
                    href={`/book/${trip.id}`}
                    className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
                  >
                    Book seat
                  </Link>
                ) : (
                  <span className="rounded-full bg-surface-sunken px-4 py-2 text-sm font-semibold text-muted">
                    Full
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
