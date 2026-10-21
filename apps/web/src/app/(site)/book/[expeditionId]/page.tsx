import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { manilaToday } from "@akyatph/schemas";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = { title: "Checkout" };

export default function BookPage({ params }: PageProps<"/book/[expeditionId]">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 md:px-8 md:py-10">
      <Suspense
        fallback={<div className="h-[640px] animate-pulse rounded-card bg-surface-sunken" />}
      >
        <Checkout params={params} />
      </Suspense>
    </main>
  );
}

async function Checkout({ params }: Pick<PageProps<"/book/[expeditionId]">, "params">) {
  const { expeditionId } = await params;
  const user = await requireUser(`/book/${expeditionId}`);
  const supabase = await createClient();
  const [{ data: trip }, { data: profile }] = await Promise.all([
    supabase
      .from("expeditions")
      .select(
        "id, title, start_date, end_date, capacity, seats_taken, price_php, status, meeting_point, meeting_at, trails (slug, name, province, municipality, masl, difficulty, photo_path), operators (name)",
      )
      .eq("id", expeditionId)
      .maybeSingle(),
    supabase
      .from("profiles")
      .select("full_name, phone, emergency_contact_name, emergency_contact_phone")
      .eq("id", user.id)
      .maybeSingle(),
  ]);

  // The unhappy paths: gone, past, cancelled, or sold out.
  const left = trip ? trip.capacity - trip.seats_taken : 0;
  const closed = !trip || trip.status !== "published" || trip.start_date <= manilaToday();
  if (!trip || !trip.trails || closed || left <= 0) {
    return (
      <div className="mx-auto max-w-lg rounded-card border border-line bg-surface-elevated p-8 text-center">
        <h1 className="text-2xl font-bold tracking-tight">
          {!trip || closed ? "This trip is no longer open for booking" : "This trip is sold out"}
        </h1>
        <p className="mt-2 text-muted">
          {!trip || closed
            ? "It may have started, been cancelled, or been taken down by its operator."
            : "Every seat is taken. Seats come back when unpaid holds run out, so check again soon."}
        </p>
        <Link
          href={trip?.trails ? `/trails/${trip.trails.slug}` : "/"}
          className="mt-6 inline-flex rounded-full bg-primary px-5 py-2.5 font-semibold text-white hover:bg-primary-hover"
        >
          {trip?.trails ? "See other dates" : "Find a climb"}
        </Link>
      </div>
    );
  }

  return (
    <CheckoutForm
      trip={{
        id: trip.id,
        title: trip.title,
        start_date: trip.start_date,
        end_date: trip.end_date,
        seatsLeft: left,
        price: Number(trip.price_php),
        meeting_point: trip.meeting_point,
        meeting_at: trip.meeting_at,
        operator: trip.operators?.name ?? "",
        trail: trip.trails,
      }}
      booker={{
        fullName: profile?.full_name ?? "",
        phone: profile?.phone ?? "",
        emergencyContactName: profile?.emergency_contact_name ?? "",
        emergencyContactPhone: profile?.emergency_contact_phone ?? "",
      }}
      today={manilaToday()}
    />
  );
}
