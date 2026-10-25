import type { Metadata } from "next";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { manilaToday } from "@akyatph/schemas";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Eyebrow, Pill, Skeleton } from "@/components/dashboard/ui";
import { dateRange, peso, plural, shortDate } from "@/lib/format";
import { requireOperator } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Payouts" };

export default function PayoutsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Payouts" }]}
        title="Payouts"
        description="After a trip ends, AkyatPH sends you what its hikers paid, less AkyatPH's commission. Refunded bookings aren't included."
      />
      <PageBody className="flex flex-col gap-6">
        <Suspense fallback={<PayoutsSkeleton />}>
          <Payouts />
        </Suspense>
      </PageBody>
    </>
  );
}

/** 0.1 → "10%", 0.125 → "12.5%" */
function percent(rate: number): string {
  return `${+(Number(rate) * 100).toFixed(2)}%`;
}

async function Payouts() {
  const { operator, role } = await requireOperator("/operator/payouts");
  if (role !== "owner") {
    return (
      <EmptyState title="Only owners see payouts">
        Ask an owner of {operator.name} about payouts.
      </EmptyState>
    );
  }

  const supabase = await createClient();
  const [payouts, terms, upcoming, config] = await Promise.all([
    supabase
      .from("payouts")
      .select(
        "id, hikers, gross_php, commission_rate, commission_php, net_php, status, paid_at, paid_reference, created_at, expeditions (id, title, start_date, end_date)",
      )
      .eq("operator_id", operator.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("operator_terms")
      .select("commission_rate")
      .eq("operator_id", operator.id)
      .maybeSingle(),
    // Paid bookings on trips that haven't ended: paid out once each trip is over.
    supabase
      .from("bookings")
      .select("total_php, expeditions!inner (operator_id, status)")
      .eq("expeditions.operator_id", operator.id)
      .eq("expeditions.status", "published")
      .in("status", ["confirmed", "checked_in"]),
    supabase.from("app_config").select("payments_mode").maybeSingle(),
  ]);
  if (payouts.error) throw payouts.error;

  const rows = payouts.data;
  const rate = Number(terms.data?.commission_rate ?? 0.1);
  const year = manilaToday().slice(0, 4);
  const pending = rows.filter((p) => p.status === "pending");
  const sentThisYear = rows.filter(
    (p) => p.status === "paid" && p.paid_at && manilaToday(new Date(p.paid_at)).startsWith(year),
  );
  const upcomingGross = (upcoming.data ?? []).reduce((n, b) => n + Number(b.total_php), 0);
  const testMode = config.data?.payments_mode === "mock";

  return (
    <>
      {testMode && (
        <p className="flex items-start gap-2 rounded-card border border-line bg-surface-elevated p-4 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          Payments are in test mode, so these payouts are practice amounts. Real payouts start once
          hikers pay through the payment gateway.
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="p-5">
          <Eyebrow>Waiting to be sent</Eyebrow>
          <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
            {peso(pending.reduce((n, p) => n + Number(p.net_php), 0))}
          </p>
          <p className="mt-3 text-sm text-muted">
            {pending.length ? `For ${plural(pending.length, "finished trip")}` : "Nothing waiting"}
          </p>
        </Card>
        <Card className="p-5">
          <Eyebrow>Sent in {year}</Eyebrow>
          <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
            {peso(sentThisYear.reduce((n, p) => n + Number(p.net_php), 0))}
          </p>
          <p className="mt-3 text-sm text-muted">{plural(sentThisYear.length, "payout")}</p>
        </Card>
        <Card className="p-5">
          <Eyebrow>On trips ahead</Eyebrow>
          <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
            {peso(Math.round(upcomingGross * (1 - rate) * 100) / 100)}
          </p>
          <p className="mt-3 text-sm text-muted">
            Paid out after each trip ends, from {peso(upcomingGross)} hikers paid so far
          </p>
        </Card>
        <Card className="p-5">
          <Eyebrow>AkyatPH commission</Eyebrow>
          <p className="mt-3 font-headline text-4xl font-extrabold text-ink">{percent(rate)}</p>
          <p className="mt-3 text-sm text-muted">
            Of what hikers pay. Hikers see one price, the one you set.
          </p>
        </Card>
      </div>

      <Card>
        <div className="px-5 pt-5 pb-3">
          <h2 className="text-xl font-semibold">Payouts</h2>
          <p className="text-sm text-muted">One for each finished trip with paid hikers.</p>
        </div>
        {rows.length === 0 ? (
          <div className="p-5 pt-0">
            <EmptyState title="No payouts yet">
              Your first one appears the day after a trip with paid hikers ends.
            </EmptyState>
          </div>
        ) : (
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                  <th className="px-5 py-3 font-bold">Trip</th>
                  <th className="px-3 py-3 text-right font-bold">Hikers</th>
                  <th className="px-3 py-3 text-right font-bold">Hikers paid</th>
                  <th className="px-3 py-3 text-right font-bold">Commission</th>
                  <th className="px-3 py-3 text-right font-bold">Your payout</th>
                  <th className="px-5 py-3 font-bold">Status</th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {rows.map((p) => (
                  <tr key={p.id} className="border-b border-line align-top last:border-0">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-ink">{p.expeditions?.title}</p>
                      {p.expeditions && (
                        <p className="text-xs text-muted">
                          {dateRange(p.expeditions.start_date, p.expeditions.end_date)}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3.5 text-right">{p.hikers}</td>
                    <td className="px-3 py-3.5 text-right">{peso(Number(p.gross_php))}</td>
                    <td className="px-3 py-3.5 text-right text-muted">
                      {peso(Number(p.commission_php))}
                      <span className="block text-xs">{percent(p.commission_rate)}</span>
                    </td>
                    <td className="px-3 py-3.5 text-right font-semibold text-ink">
                      {peso(Number(p.net_php))}
                    </td>
                    <td className="px-5 py-3.5">
                      {p.status === "paid" ? (
                        <>
                          <Pill tone="success">Sent</Pill>
                          <p className="mt-1 text-xs text-muted">
                            {p.paid_at && shortDate(p.paid_at)} · Ref {p.paid_reference}
                          </p>
                        </>
                      ) : (
                        <Pill tone="warning">Waiting</Pill>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}

function PayoutsSkeleton() {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
      <Skeleton className="h-96" />
    </>
  );
}
