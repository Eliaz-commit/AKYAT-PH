"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { BadgeCheck, CalendarCheck, CalendarClock, Check, MapPin, ShieldCheck } from "lucide-react";
import { SeatsBadge } from "@/components/seats-badge";
import { RatingSummary } from "@/components/stars";
import {
  dateParts,
  dateRange,
  meetingTime,
  peso,
  plural,
  tripLength,
  weekdayRange,
} from "@/lib/format";
import { itineraryDays, parseItinerary } from "@/lib/itinerary";

export type PickerTrip = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  capacity: number;
  seats_taken: number;
  price_php: number;
  inclusions: string[];
  itinerary: unknown;
  meeting_point: string | null;
  meeting_at: string | null;
  operator: string;
  operatorId: string;
};

export type OperatorRating = { rating: number | null; count: number };

/**
 * The departures, the chosen trip's operator, plan, and inclusions, and the booking card.
 * The trail's own details come in as children so they render on the server.
 */
export function TripPicker({
  trips,
  ratings,
  after,
  children,
}: {
  trips: PickerTrip[];
  /** Each operator's rating across all its trips, by operator id. */
  ratings: Record<string, OperatorRating>;
  /** Rendered at the end of the main column (the trail's reviews). */
  after?: ReactNode;
  children: ReactNode;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const trip =
    trips.find((t) => t.id === picked) ?? trips.find((t) => t.capacity > t.seats_taken) ?? null;
  const seatsLeft = trip ? trip.capacity - trip.seats_taken : 0;
  const stops = trip ? parseItinerary(trip.itinerary) : [];
  const days = itineraryDays(stops);

  const booking = (
    <>
      <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
        Price per hiker
      </p>
      {trip ? (
        <>
          <p className="mt-1 font-headline text-3xl font-extrabold text-ink">
            {peso(trip.price_php)}{" "}
            <span className="text-base font-normal text-muted">/ person</span>
          </p>
          <p className="mt-1 text-sm text-muted">
            {dateRange(trip.start_date, trip.end_date)} · {plural(seatsLeft, "seat")} left
          </p>
        </>
      ) : (
        <p className="mt-1 font-semibold text-muted">No open trips yet</p>
      )}
    </>
  );
  const bookButton =
    trip && seatsLeft > 0 ? (
      <Link
        href={`/book/${trip.id}`}
        className="flex h-12 items-center justify-center gap-2 rounded-full bg-terracotta px-6 font-semibold text-white transition-colors hover:bg-terracotta-hover"
      >
        Book now
        <CalendarCheck className="size-4" aria-hidden />
      </Link>
    ) : (
      <span className="flex h-12 items-center justify-center rounded-full bg-surface-sunken px-6 font-semibold text-muted">
        Book now
      </span>
    );

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-6">
        {children}

        <section>
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-2xl font-bold tracking-tight">Choose a departure</h2>
            {trips.length > 0 && (
              <span className="text-sm font-semibold text-terracotta">
                {plural(trips.length, "trip")}
              </span>
            )}
          </div>
          {trips.length === 0 ? (
            <div className="mt-4 flex gap-4 rounded-card border border-dashed border-line-strong bg-surface-elevated p-5">
              <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <CalendarClock className="size-5" aria-hidden />
              </span>
              <div>
                <p className="font-semibold text-ink">No departures open yet</p>
                <p className="mt-1 text-sm text-muted">
                  Verified operators add trips here once their permits are lined up. Until then,
                  read up on the trail and get your fit-to-climb certificate ready.
                </p>
                <Link
                  href="/#trails"
                  className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
                >
                  See trails with open trips
                </Link>
              </div>
            </div>
          ) : (
            <div role="radiogroup" aria-label="Departures" className="mt-4 flex flex-col gap-3">
              {trips.map((t) => {
                const left = t.capacity - t.seats_taken;
                const full = left <= 0;
                const selected = t.id === trip?.id;
                const start = dateParts(t.start_date);
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={full}
                    onClick={() => setPicked(t.id)}
                    className={`flex items-center gap-4 rounded-xl border-[1.5px] p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                      selected
                        ? "border-primary bg-primary-soft/30"
                        : "border-line bg-surface-elevated hover:border-line-strong"
                    }`}
                  >
                    <span
                      className={`flex h-14 w-13 shrink-0 flex-col items-center justify-center rounded-lg ${
                        selected ? "bg-primary text-white" : "bg-surface-sunken text-ink"
                      }`}
                    >
                      <span className="text-[10px] font-bold tracking-[0.06em] uppercase">
                        {start.month}
                      </span>
                      <span className="font-headline text-xl font-bold">
                        {String(start.day).padStart(2, "0")}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block font-semibold text-ink ${full ? "line-through" : ""}`}
                      >
                        {dateRange(t.start_date, t.end_date)} (
                        {weekdayRange(t.start_date, t.end_date)})
                      </span>
                      <span className="block truncate text-sm text-muted">
                        {t.title} · {tripLength(t.start_date, t.end_date)} · {t.operator}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1.5">
                      <SeatsBadge left={left} />
                      <span className="text-sm font-bold text-ink">{peso(t.price_php)}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {trip && (
          <section className="rounded-card border border-line bg-surface-elevated p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-headline text-lg font-semibold text-ink">{trip.operator}</p>
                <p className="text-sm text-muted">Tour operator for this trip</p>
                {ratings[trip.operatorId] && (
                  <RatingSummary
                    rating={ratings[trip.operatorId].rating}
                    count={ratings[trip.operatorId].count}
                    className="mt-1"
                  />
                )}
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-xs font-bold text-primary">
                <BadgeCheck className="size-3.5" aria-hidden />
                Verified operator
              </span>
            </div>
            {trip.meeting_point && (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-surface p-3 text-sm">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <span>
                  <span className="block font-semibold text-ink">{trip.meeting_point}</span>
                  <span className="text-muted">
                    {trip.meeting_at
                      ? `Assembly ${meetingTime(trip.meeting_at)}`
                      : "Assembly point"}
                  </span>
                </span>
              </p>
            )}
          </section>
        )}

        {trip && days.length > 0 && (
          <section>
            <h2 className="text-2xl font-bold tracking-tight">Day by day</h2>
            <div className="mt-4 flex flex-col gap-3">
              {days.map((day) => (
                <div key={day} className="rounded-card border border-line bg-surface-elevated p-5">
                  <p className="flex items-center gap-3 font-headline text-lg font-semibold text-ink">
                    <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
                      {String(day).padStart(2, "0")}
                    </span>
                    Day {day}
                  </p>
                  <ul className="mt-3 flex flex-col gap-2">
                    {stops
                      .filter((s) => s.day === day)
                      .map((s, i) => (
                        <li key={i} className="flex gap-3 text-sm">
                          <span className="w-14 shrink-0 rounded-md bg-amber-soft px-2 py-0.5 text-center text-xs font-bold text-amber-text">
                            {s.time || "—"}
                          </span>
                          <span className="text-body">{s.activity}</span>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}

        {trip && trip.inclusions.length > 0 && (
          <section>
            <h2 className="text-2xl font-bold tracking-tight">What&apos;s included</h2>
            <ul className="mt-4 grid gap-2 rounded-card border border-line bg-surface-elevated p-5 sm:grid-cols-2">
              {trip.inclusions.map((item) => (
                <li key={item} className="flex items-start gap-2 text-sm">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </section>
        )}

        {after}
      </div>

      <aside className="hidden lg:block">
        <div className="sticky top-6 flex flex-col gap-4 rounded-card border border-line bg-surface-elevated p-5 shadow-raised">
          {booking}
          {bookButton}
          <p className="flex items-start gap-2 text-xs text-muted">
            <ShieldCheck className="size-4 shrink-0 text-primary" aria-hidden />
            If the park rejects the trip&apos;s permit, the trip is cancelled and you get a full
            refund.
          </p>
        </div>
      </aside>

      {/* On phones the price and Book button stay at the bottom of the screen. */}
      <div
        data-bottom-bar
        className="fixed inset-x-0 bottom-0 z-20 flex items-center gap-4 border-t border-line bg-surface-elevated px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        <div className="min-w-0 flex-1">{booking}</div>
        <div className="shrink-0">{bookButton}</div>
      </div>
    </div>
  );
}
