import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Search } from "lucide-react";
import { inputClass } from "@/components/dashboard/field";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { BookingPill } from "@/components/dashboard/status";
import { Card, EmptyState, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { requireAdmin } from "@/lib/auth";
import { dateRange, peso, plural, shortDate } from "@/lib/format";
import { bookerName } from "@/lib/operator-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Bookings" };

export default function AdminBookingsPage({ searchParams }: PageProps<"/admin/bookings">) {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }, { label: "Bookings" }]}
        title="Bookings"
        description="Find a booking by its reference to help a hiker or refund them. Refunds are logged."
      />
      <PageBody className="flex flex-col gap-5">
        <form className="flex max-w-xl gap-2" role="search">
          <label htmlFor="booking-search" className="sr-only">
            Booking reference
          </label>
          <input
            id="booking-search"
            name="q"
            placeholder="AKY-3F9A21C0"
            autoComplete="off"
            className={`${inputClass} font-mono uppercase`}
          />
          <button type="submit" className={buttonClass("primary")}>
            <Search className="size-4" aria-hidden />
            Find
          </button>
        </form>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <BookingList searchParams={searchParams} />
        </Suspense>
      </PageBody>
    </>
  );
}

async function BookingList({ searchParams }: Pick<PageProps<"/admin/bookings">, "searchParams">) {
  await requireAdmin("/admin/bookings");
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw)?.trim().toUpperCase() ?? "";
  const supabase = await createClient();
  let query = supabase
    .from("bookings")
    .select(
      "id, reference, status, seats, total_php, created_at, expeditions (title, start_date, end_date), participants (full_name, is_booker)",
    )
    .order("created_at", { ascending: false })
    .limit(50);
  if (q) query = query.ilike("reference", `%${q.replace(/[%_]/g, "")}%`);
  const { data: bookings } = await query;

  if (!bookings?.length) {
    return <EmptyState title={q ? `No booking matches “${q}”` : "No bookings yet"} />;
  }

  return (
    <Card>
      <p className="border-b border-line px-5 py-3 text-sm text-muted">
        {q ? `${plural(bookings.length, "match", "matches")} for “${q}”` : "The 50 newest bookings"}
      </p>
      <ul className="divide-y divide-line">
        {bookings.map((b) => (
          <li key={b.id}>
            <Link
              href={`/admin/bookings/${b.id}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-surface"
            >
              <span className="w-32 font-mono text-sm font-semibold text-ink">{b.reference}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">
                  {bookerName(b.participants)}
                </span>
                <span className="block truncate text-sm text-muted">
                  {b.expeditions?.title} ·{" "}
                  {b.expeditions ? dateRange(b.expeditions.start_date, b.expeditions.end_date) : ""}
                </span>
              </span>
              <span className="text-sm text-muted">
                {plural(b.seats, "seat")} · {peso(Number(b.total_php))} · {shortDate(b.created_at)}
              </span>
              <BookingPill status={b.status} />
              <ChevronRight className="size-4 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
