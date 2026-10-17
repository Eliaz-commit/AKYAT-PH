import type { Metadata } from "next";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";

export const metadata: Metadata = { title: "My account" };

export default function AccountPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 md:px-12">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-card bg-surface-sunken" />}>
        <AccountDetails />
      </Suspense>
    </main>
  );
}

type Trip = { title: string; start_date: string };
type BookingRow = {
  id: string;
  reference: string;
  status: string;
  seats: number;
  total_php: number;
  expeditions: Trip | Trip[] | null;
};

// bookings → expeditions is many-to-one, so this is one object; the placeholder DB types
// can't know that, so accept both shapes.
function tripOf(b: BookingRow): Trip | null {
  return Array.isArray(b.expeditions) ? (b.expeditions[0] ?? null) : b.expeditions;
}

async function AccountDetails() {
  const user = await requireUser("/account");
  const supabase = await createClient();
  // RLS returns only this user's bookings; no filter needed, but it documents intent.
  const { data } = await supabase
    .from("bookings")
    .select("id, reference, status, seats, total_php, expeditions (title, start_date)")
    .eq("booker_id", user.id)
    .order("created_at", { ascending: false });
  const bookings = (data ?? []) as unknown as BookingRow[];

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{user.fullName || "My account"}</h1>
          <p className="mt-1 text-muted">{user.email}</p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-full border-[1.5px] border-line-strong px-4 py-2 text-sm font-semibold hover:bg-surface-sunken"
          >
            Sign out
          </button>
        </form>
      </div>

      <h2 className="mt-10 text-xl font-semibold">My bookings</h2>
      {bookings.length === 0 ? (
        <p className="mt-3 text-muted">No bookings yet.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {bookings.map((b) => {
            const trip = tripOf(b);
            return (
              <li
                key={b.id}
                className="flex items-center justify-between rounded-card border border-line bg-surface-elevated p-4"
              >
                <div>
                  <p className="font-semibold text-ink">{trip?.title ?? "Trip"}</p>
                  <p className="text-sm text-muted">
                    {b.reference} · {b.seats} {b.seats === 1 ? "seat" : "seats"} · ₱
                    {Number(b.total_php).toLocaleString("en-PH")}
                    {trip && ` · ${trip.start_date}`}
                  </p>
                </div>
                <span className="rounded-full bg-surface-sunken px-2.5 py-1 text-[10px] font-bold tracking-[0.06em] text-body uppercase">
                  {b.status.replace("_", " ")}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
