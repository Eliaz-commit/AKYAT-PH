import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { manilaToday } from "@akyatph/schemas";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import {
  Card,
  EmptyState,
  Eyebrow,
  Meter,
  Pill,
  Skeleton,
  type Tone,
} from "@/components/dashboard/ui";
import { RatingSummary } from "@/components/stars";
import { dateRange, peso, plural } from "@/lib/format";
import { requireOperator } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";
import { MonthChart, type MonthBar } from "./month-chart";

export const metadata: Metadata = { title: "Analytics" };

const RANGES = [
  { key: "year", label: "This year" },
  { key: "12m", label: "Last 12 months" },
  { key: "all", label: "All time" },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function AnalyticsPage({ searchParams }: PageProps<"/operator/analytics">) {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Analytics" }]}
        title="Analytics"
        description="How your trips sell, how ready hikers are, who shows up, and how they rate them. A trip counts in the month it starts."
      />
      <PageBody className="flex flex-col gap-6">
        <Suspense fallback={<AnalyticsSkeleton />}>
          <Analytics searchParams={searchParams} />
        </Suspense>
      </PageBody>
    </>
  );
}

/** YYYY-MM plus some months. */
function addMonths(month: string, count: number): string {
  const [year, m] = month.split("-").map(Number);
  const total = year * 12 + (m - 1) + count;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/** The last day of a YYYY-MM month. */
function lastDay(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

function monthsBetween(first: string, last: string): string[] {
  const months: string[] = [];
  for (let m = first; m <= last; m = addMonths(m, 1)) months.push(m);
  return months;
}

/** Start dates the range covers (inclusive; null is open-ended) and the months it charts. */
function rangeFor(key: RangeKey, today: string) {
  const thisMonth = today.slice(0, 7);
  if (key === "year") {
    const year = today.slice(0, 4);
    return {
      from: `${year}-01-01`,
      to: `${year}-12-31`,
      months: monthsBetween(`${year}-01`, `${year}-12`),
    };
  }
  if (key === "12m") {
    const first = addMonths(thisMonth, -11);
    return { from: `${first}-01`, to: lastDay(thisMonth), months: monthsBetween(first, thisMonth) };
  }
  return { from: null, to: null, months: null };
}

type Stat = {
  expedition_id: string;
  title: string;
  trail_name: string;
  trail_slug: string;
  start_date: string;
  end_date: string;
  status: "draft" | "published" | "cancelled" | "completed";
  capacity: number;
  paid_bookings: number;
  paid_seats: number;
  checked_in_seats: number;
  gross_php: number;
  cancelled_bookings: number;
  refunded_php: number;
  expired_holds: number;
  resolved_holds: number;
  paid_ever: number;
  cancelled_after_paying: number;
  requirements_total: number;
  requirements_verified: number;
  review_count: number;
  avg_rating: number | null;
};

const sum = (rows: Stat[], pick: (r: Stat) => number) =>
  rows.reduce((total, r) => total + Number(pick(r)), 0);

const STATUS: Record<Stat["status"], { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "On sale", tone: "success" },
  completed: { label: "Completed", tone: "neutral" },
  cancelled: { label: "Called off", tone: "danger" },
};

async function Analytics({ searchParams }: Pick<PageProps<"/operator/analytics">, "searchParams">) {
  const { operator } = await requireOperator("/operator/analytics");
  const raw = (await searchParams).range;
  const picked = Array.isArray(raw) ? raw[0] : raw;
  const range: RangeKey = RANGES.some((r) => r.key === picked) ? (picked as RangeKey) : "year";
  const today = manilaToday();
  const { from, to, months } = rangeFor(range, today);

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("operator_trip_stats", {
    p_operator_id: operator.id,
    ...(from ? { p_from: from } : {}),
    ...(to ? { p_to: to } : {}),
  });
  if (error) throw error;
  const rows = (data ?? []) as Stat[];

  const tabs = (
    <nav aria-label="Period" className="flex flex-wrap gap-2">
      {RANGES.map((r) => (
        <Link
          key={r.key}
          href={r.key === "year" ? "/operator/analytics" : `/operator/analytics?range=${r.key}`}
          aria-current={r.key === range ? "page" : undefined}
          className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
            r.key === range
              ? "bg-primary text-white"
              : "bg-surface-elevated text-body ring-1 ring-line hover:bg-surface-sunken"
          }`}
        >
          {r.label}
        </Link>
      ))}
    </nav>
  );

  if (rows.length === 0) {
    return (
      <>
        {tabs}
        <EmptyState title="No trips in this period">
          Trips show up here once they go on sale. Try another period.
        </EmptyState>
      </>
    );
  }

  // ── Totals ──
  const live = rows.filter((r) => r.status !== "cancelled");
  const finished = rows.filter((r) => r.status === "completed");
  const value = sum(rows, (r) => r.gross_php);
  const paidBookings = sum(rows, (r) => r.paid_bookings);
  const hikers = sum(rows, (r) => r.paid_seats);
  const seatsSold = sum(live, (r) => r.paid_seats);
  const seats = sum(live, (r) => r.capacity);
  const finishedHikers = sum(finished, (r) => r.paid_seats);
  const checkedIn = sum(finished, (r) => r.checked_in_seats);
  const reviews = sum(rows, (r) => r.review_count);
  const rating = reviews ? sum(rows, (r) => (r.avg_rating ?? 0) * r.review_count) / reviews : null;
  const cancellations = sum(rows, (r) => r.cancelled_bookings);
  const refunded = sum(rows, (r) => r.refunded_php);
  // Called-off trips are left out of cancellations and requirements: the operator cancelled them.
  const resolvedHolds = sum(rows, (r) => r.resolved_holds);
  const expiredHolds = sum(rows, (r) => r.expired_holds);
  const paidEver = sum(live, (r) => r.paid_ever);
  const cancelledAfterPaying = sum(live, (r) => r.cancelled_after_paying);
  const requirements = sum(live, (r) => r.requirements_total);
  const verified = sum(live, (r) => r.requirements_verified);

  // ── Months ──
  const starts = rows.map((r) => r.start_date.slice(0, 7)).sort();
  const chartMonths = months ?? monthsBetween(starts[0], starts[starts.length - 1]).slice(-36);
  const bars: MonthBar[] = chartMonths.map((key, i) => {
    const inMonth = rows.filter((r) => r.start_date.startsWith(key));
    const month = Number(key.slice(5, 7));
    return {
      key,
      label: MONTHS[month - 1],
      year: i === 0 || month === 1 ? key.slice(0, 4) : null,
      value: sum(inMonth, (r) => r.gross_php),
      hikers: sum(inMonth, (r) => r.paid_seats),
      trips: inMonth.filter((r) => r.status !== "cancelled").length,
    };
  });

  // ── Trails ──
  const trails = new Map<
    string,
    {
      name: string;
      slug: string;
      trips: number;
      hikers: number;
      value: number;
      stars: number;
      reviews: number;
    }
  >();
  for (const r of live) {
    const t = trails.get(r.trail_slug) ?? {
      name: r.trail_name,
      slug: r.trail_slug,
      trips: 0,
      hikers: 0,
      value: 0,
      stars: 0,
      reviews: 0,
    };
    t.trips += 1;
    t.hikers += r.paid_seats;
    t.value += Number(r.gross_php);
    t.stars += (r.avg_rating ?? 0) * r.review_count;
    t.reviews += r.review_count;
    trails.set(r.trail_slug, t);
  }
  const byTrail = [...trails.values()].sort((a, b) => b.value - a.value || b.hikers - a.hikers);

  return (
    <>
      {tabs}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <Eyebrow>Bookings value</Eyebrow>
          <p className="mt-3 font-headline text-4xl font-extrabold text-ink">{peso(value)}</p>
          <p className="mt-3 text-sm text-muted">
            From {plural(paidBookings, "paid booking")}
            {cancellations > 0 &&
              ` · ${plural(cancellations, "cancellation")}${refunded > 0 ? `, ${peso(refunded)} refunded` : ""}`}
          </p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between gap-2">
            <Eyebrow>Seats filled</Eyebrow>
            {seats > 0 && (
              <span className="text-sm font-bold text-ink">
                {Math.round((seatsSold / seats) * 100)}%
              </span>
            )}
          </div>
          <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
            {hikers}
            <span className="text-xl font-semibold text-muted">
              {" "}
              {hikers === 1 ? "hiker" : "hikers"}
            </span>
          </p>
          <div className="mt-3">
            <Meter value={seatsSold} max={seats} />
          </div>
          <p className="mt-2 text-sm text-muted">
            {seatsSold} of {plural(seats, "seat")} on {plural(live.length, "trip")}
          </p>
        </Card>
        <Card className="p-5">
          <Eyebrow>Checked in</Eyebrow>
          {checkedIn > 0 ? (
            <>
              <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
                {Math.round((checkedIn / finishedHikers) * 100)}%
              </p>
              <p className="mt-3 text-sm text-muted">
                {checkedIn} of {plural(finishedHikers, "paid hiker")} on finished trips
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 font-headline text-4xl font-extrabold text-muted">—</p>
              <p className="mt-3 text-sm text-muted">
                Check hikers in on the manifest to see who shows up.
              </p>
            </>
          )}
        </Card>
        <Card className="p-5">
          <Eyebrow>Hiker rating</Eyebrow>
          {rating !== null ? (
            <>
              <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
                {rating.toFixed(1)}
                <span className="text-xl font-semibold text-muted"> / 5</span>
              </p>
              <p className="mt-3 text-sm text-muted">
                From {plural(reviews, "review")} ·{" "}
                <Link
                  href="/operator/reviews"
                  className="font-semibold text-body hover:text-primary"
                >
                  Read them
                </Link>
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 font-headline text-4xl font-extrabold text-muted">—</p>
              <p className="mt-3 text-sm text-muted">
                Hikers can review a trip once it&apos;s over.
              </p>
            </>
          )}
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <RateCard
          label="Holds that expired"
          part={expiredHolds}
          whole={resolvedHolds}
          detail={`${expiredHolds} of ${plural(resolvedHolds, "hold")} ran out unpaid`}
          empty="Shows once holds are paid or run out."
        />
        <RateCard
          label="Cancellation rate"
          part={cancelledAfterPaying}
          whole={paidEver}
          detail={`${cancelledAfterPaying} of ${plural(paidEver, "paid booking")} cancelled, called-off trips left out`}
          empty="Shows once hikers have paid."
        />
        <RateCard
          label="Requirements verified"
          part={verified}
          whole={requirements}
          detail={`${verified} of ${plural(requirements, "item")} for paid hikers`}
          empty="Shows once hikers have paid."
          meter
        />
      </div>

      <Card className="p-5 md:p-6">
        <h2 className="text-xl font-semibold">Bookings value by month</h2>
        <p className="mb-5 text-sm text-muted">
          What hikers paid for the trips starting each month, cancellations left out.
        </p>
        <MonthChart bars={bars} />
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <div className="px-5 pt-5 pb-3">
            <h2 className="text-xl font-semibold">Trips</h2>
            <p className="text-sm text-muted">Newest first. Open one for its manifest.</p>
          </div>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                  <th className="px-5 py-3 font-bold">Trip</th>
                  <th className="px-3 py-3 font-bold">Status</th>
                  <th className="px-3 py-3 font-bold">Seats sold</th>
                  <th className="px-3 py-3 text-right font-bold">Checked in</th>
                  <th className="px-3 py-3 text-right font-bold">Value</th>
                  <th className="px-5 py-3 font-bold">Rating</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rows.map((r) => (
                  <tr
                    key={r.expedition_id}
                    className="border-b border-line align-top last:border-0"
                  >
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/operator/expeditions/${r.expedition_id}`}
                        className="font-semibold text-ink hover:text-primary"
                      >
                        {r.title}
                      </Link>
                      <p className="text-xs text-muted">
                        {r.trail_name} · {dateRange(r.start_date, r.end_date)}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>
                    </td>
                    <td className="px-3 py-3.5">
                      {r.status === "cancelled" ? (
                        <span className="text-muted">—</span>
                      ) : (
                        <div className="w-28">
                          <p className="mb-1 text-xs text-body">
                            {r.paid_seats} / {r.capacity}
                          </p>
                          <Meter value={r.paid_seats} max={r.capacity} />
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right">
                      {r.status === "completed" ? `${r.checked_in_seats} / ${r.paid_seats}` : "—"}
                    </td>
                    <td className="px-3 py-3.5 text-right">
                      <span className="font-semibold text-ink">{peso(Number(r.gross_php))}</span>
                      {r.cancelled_bookings > 0 && (
                        <p className="text-xs text-muted">
                          {plural(r.cancelled_bookings, "cancellation")}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5">
                      {r.review_count > 0 ? (
                        <RatingSummary rating={Number(r.avg_rating)} count={r.review_count} />
                      ) : (
                        <span className="text-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="self-start">
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-xl font-semibold">By trail</h2>
          </div>
          <ul className="divide-y divide-line">
            {byTrail.map((t) => (
              <li key={t.slug} className="flex items-start justify-between gap-3 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">{t.name}</p>
                  <p className="text-xs text-muted">
                    {plural(t.trips, "trip")} · {plural(t.hikers, "hiker")}
                  </p>
                  {t.reviews > 0 && (
                    <RatingSummary
                      rating={t.stars / t.reviews}
                      count={t.reviews}
                      className="mt-1"
                    />
                  )}
                </div>
                <span className="shrink-0 font-semibold text-ink tabular-nums">
                  {peso(t.value)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}

/** A share of a whole as a big percentage, or a dash while there's nothing to count. */
function RateCard({
  label,
  part,
  whole,
  detail,
  empty,
  meter = false,
}: {
  label: string;
  part: number;
  whole: number;
  detail: string;
  empty: string;
  meter?: boolean;
}) {
  return (
    <Card className="p-5">
      <Eyebrow>{label}</Eyebrow>
      {whole > 0 ? (
        <>
          <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
            {Math.round((part / whole) * 100)}%
          </p>
          {meter && (
            <div className="mt-3">
              <Meter value={part} max={whole} />
            </div>
          )}
          <p className="mt-3 text-sm text-muted">{detail}</p>
        </>
      ) : (
        <>
          <p className="mt-3 font-headline text-4xl font-extrabold text-muted">—</p>
          <p className="mt-3 text-sm text-muted">{empty}</p>
        </>
      )}
    </Card>
  );
}

function AnalyticsSkeleton() {
  return (
    <>
      <Skeleton className="h-10 w-80" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
      <Skeleton className="h-80" />
      <Skeleton className="h-96" />
    </>
  );
}
