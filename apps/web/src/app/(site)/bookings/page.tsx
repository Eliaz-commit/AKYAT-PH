import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { manilaToday } from "@akyatph/schemas";
import { BookingPill } from "@/components/booking-pill";
import { TrailPhoto } from "@/components/trail-photo";
import { dateRange, peso, plural } from "@/lib/format";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "My bookings" };

export default function BookingsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 md:px-8">
      <h1 className="text-3xl font-bold tracking-tight">My bookings</h1>
      <p className="mt-1 text-muted">
        Your trips, their permits, and your group&apos;s medical certificates.
      </p>
      <Suspense fallback={<div className="mt-8 h-64 skeleton rounded-card bg-surface-sunken" />}>
        <BookingList />
      </Suspense>
    </main>
  );
}

async function BookingList() {
  const user = await requireUser("/bookings");
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select(
      "id, reference, status, seats, total_php, created_at, expeditions (title, start_date, end_date, trails (name, slug, photo_path)), reviews (id)",
    )
    .eq("booker_id", user.id)
    .order("created_at", { ascending: false });
  const bookings = (data ?? []).filter((b) => b.expeditions?.trails);

  if (bookings.length === 0) {
    return (
      <div className="mt-8 rounded-card border border-dashed border-line-strong px-6 py-12 text-center">
        <p className="font-semibold text-ink">No bookings yet</p>
        <p className="mt-1 text-sm text-muted">
          Pick a summit and a departure. Your permit status shows up here.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex rounded-full bg-primary px-5 py-2.5 font-semibold text-white hover:bg-primary-hover"
        >
          Find a climb
        </Link>
      </div>
    );
  }

  const today = manilaToday();
  const upcoming = bookings.filter(
    (b) =>
      ["held", "confirmed", "checked_in"].includes(b.status) && b.expeditions!.end_date >= today,
  );
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <div className="mt-8 flex flex-col gap-10">
      {[
        { title: "Upcoming", list: upcoming },
        { title: "Past and cancelled", list: past },
      ].map(
        (group) =>
          group.list.length > 0 && (
            <section key={group.title}>
              <h2 className="text-lg font-semibold">
                {group.title} <span className="font-normal text-muted">({group.list.length})</span>
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {group.list.map((b, i) => {
                  const trip = b.expeditions!;
                  return (
                    <li key={b.id} className="enter-up" style={{ "--i": i } as CSSProperties}>
                      <Link
                        href={`/bookings/${b.id}`}
                        className="flex items-center gap-4 overflow-hidden rounded-card border border-line bg-surface-elevated pr-4 transition-shadow hover:shadow-raised"
                      >
                        <TrailPhoto
                          trail={trip.trails!}
                          alt=""
                          sizes="112px"
                          className="h-24 w-28 shrink-0"
                        />
                        <div className="min-w-0 flex-1 py-3">
                          <p className="truncate font-semibold text-ink">{trip.trails!.name}</p>
                          <p className="truncate text-sm text-muted">
                            {trip.title} · {dateRange(trip.start_date, trip.end_date)}
                          </p>
                          <p className="text-xs text-muted">
                            {b.reference} · {plural(b.seats, "hiker")} · {peso(Number(b.total_php))}
                          </p>
                        </div>
                        {b.status === "completed" && !b.reviews && (
                          <span className="shrink-0 rounded-full bg-amber-soft px-2.5 py-1 text-[11px] font-bold text-amber-text uppercase">
                            Leave a review
                          </span>
                        )}
                        <BookingPill status={b.status} />
                        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ),
      )}
    </div>
  );
}
