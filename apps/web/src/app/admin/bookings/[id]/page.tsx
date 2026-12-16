import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { BookingPill } from "@/components/dashboard/status";
import { Card, Eyebrow, Skeleton } from "@/components/dashboard/ui";
import { requireAdmin } from "@/lib/auth";
import { dateRange, dateTime, peso, plural } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { RefundForm } from "./refund-form";

export const metadata: Metadata = { title: "Booking" };

export default function AdminBookingPage({ params }: PageProps<"/admin/bookings/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-96" />}>
      <AdminBooking params={params} />
    </Suspense>
  );
}

async function AdminBooking({ params }: Pick<PageProps<"/admin/bookings/[id]">, "params">) {
  const { id } = await params;
  await requireAdmin(`/admin/bookings/${id}`);
  const supabase = await createClient();
  const [{ data: b }, { data: audit }] = await Promise.all([
    supabase
      .from("bookings")
      .select(
        `id, reference, status, seats, total_php, created_at, confirmed_at, cancelled_at, cancel_reason,
         expeditions (title, start_date, end_date, operators (name)),
         participants (id, full_name, is_booker, created_at),
         payments (provider, provider_ref, amount_php, status, paid_at, refunded_at, refund_due_at, refund_error)`,
      )
      .eq("id", id)
      .order("created_at", { referencedTable: "participants" })
      .maybeSingle(),
    supabase
      .from("audit_log")
      .select("id, action, detail, created_at")
      .eq("subject_id", id)
      .order("created_at", { ascending: false }),
  ]);
  if (!b) notFound();
  const active = b.status === "held" || b.status === "confirmed";

  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/admin", label: "Admin" },
          { href: "/admin/bookings", label: "Bookings" },
          { label: b.reference },
        ]}
        title={<span className="font-mono">{b.reference}</span>}
        badges={<BookingPill status={b.status} />}
        description={
          b.expeditions
            ? `${b.expeditions.title} · ${dateRange(b.expeditions.start_date, b.expeditions.end_date)} · ${b.expeditions.operators?.name ?? ""}`
            : undefined
        }
      />
      <PageBody className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <Eyebrow>Hikers ({b.participants.length})</Eyebrow>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {b.participants.map((p) => (
                <li key={p.id} className="text-ink">
                  {p.full_name}
                  {p.is_booker && <span className="ml-2 text-muted">(booker)</span>}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-xs text-muted">
              Contact details and medical certificates are on the operator&apos;s manifest, not
              here.
            </p>
          </Card>
          <Card className="p-5">
            <Eyebrow>Payments</Eyebrow>
            {b.payments.length === 0 ? (
              <p className="mt-3 text-sm text-muted">No payment yet.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2 text-sm">
                {b.payments.map((p) => (
                  <li key={p.provider_ref} className="flex flex-wrap justify-between gap-2">
                    <span className="font-mono text-xs text-muted">
                      {p.provider === "mock" ? "Test mode" : p.provider} · {p.provider_ref}
                    </span>
                    <span className="font-semibold text-ink">
                      {peso(Number(p.amount_php))} · {p.status}
                      {p.refunded_at
                        ? ` ${dateTime(p.refunded_at)}`
                        : p.paid_at
                          ? ` ${dateTime(p.paid_at)}`
                          : ""}
                    </span>
                    {p.status === "succeeded" && p.refund_error && (
                      <span className="w-full text-xs font-semibold text-danger">
                        PayMongo refused the refund ({p.refund_error}). Refund it from the PayMongo
                        dashboard.
                      </span>
                    )}
                    {p.status === "succeeded" && p.refund_due_at && !p.refund_error && (
                      <span className="w-full text-xs text-muted">Refund on the way.</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card className="p-5">
            <Eyebrow>History</Eyebrow>
            <ul className="mt-3 flex flex-col gap-2 text-sm">
              <li>
                Booked {dateTime(b.created_at)} · {plural(b.seats, "seat")} ·{" "}
                {peso(Number(b.total_php))}
              </li>
              {b.confirmed_at && <li>Paid {dateTime(b.confirmed_at)}</li>}
              {b.cancelled_at && (
                <li>
                  Cancelled {dateTime(b.cancelled_at)}
                  {b.cancel_reason ? `: ${b.cancel_reason}` : ""}
                </li>
              )}
              {(audit ?? []).map((a) => {
                const detail = (a.detail ?? {}) as { reason?: string };
                return (
                  <li key={a.id} className="text-muted">
                    Admin action {a.action} · {dateTime(a.created_at)}
                    {detail.reason ? `: ${detail.reason}` : ""}
                  </li>
                );
              })}
            </ul>
          </Card>
        </div>
        <Card className="self-start p-5">
          <h2 className="text-lg font-semibold">Cancel and refund</h2>
          {active ? (
            <div className="mt-3">
              <RefundForm bookingId={b.id} paid={b.status === "confirmed"} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">
              This booking is {b.status.replace("_", " ")}, so there&apos;s nothing to cancel.
            </p>
          )}
        </Card>
      </PageBody>
    </>
  );
}
