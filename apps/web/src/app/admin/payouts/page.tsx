import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Skeleton } from "@/components/dashboard/ui";
import { VerificationBadge } from "@/components/dashboard/verification-badge";
import { requireAdmin } from "@/lib/auth";
import { dateRange, dateTime, peso, plural } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { CommissionForm, MarkPaidForm } from "./payout-forms";

export const metadata: Metadata = { title: "Payouts" };

export default function AdminPayoutsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }, { label: "Payouts" }]}
        title="Payouts"
        description="Each finished trip with paid hikers owes its operator what they paid, less the commission. Send the money by bank transfer or e-wallet, then record the reference here. The owners are told, and it's logged."
      />
      <PageBody className="flex flex-col gap-8">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <AdminPayouts />
        </Suspense>
      </PageBody>
    </>
  );
}

function percent(rate: number): number {
  return +(Number(rate) * 100).toFixed(2);
}

async function AdminPayouts() {
  await requireAdmin("/admin/payouts");
  const supabase = await createClient();
  const [payouts, terms] = await Promise.all([
    supabase
      .from("payouts")
      .select(
        "id, hikers, gross_php, commission_rate, commission_php, net_php, status, paid_at, paid_reference, created_at, operators (name), expeditions (title, start_date, end_date)",
      )
      .order("created_at"),
    supabase
      .from("operator_terms")
      .select("operator_id, commission_rate, updated_at, operators (name, verification_status)"),
  ]);
  if (payouts.error) throw payouts.error;
  if (terms.error) throw terms.error;

  const pending = payouts.data.filter((p) => p.status === "pending");
  const sent = payouts.data
    .filter((p) => p.status === "paid")
    .sort((a, b) => (b.paid_at ?? "").localeCompare(a.paid_at ?? ""))
    .slice(0, 30);
  const rates = [...terms.data].sort((a, b) =>
    (a.operators?.name ?? "").localeCompare(b.operators?.name ?? ""),
  );
  const owed = pending.reduce((n, p) => n + Number(p.net_php), 0);

  return (
    <>
      <section>
        <h2 className="mb-3 text-lg font-semibold">
          To send{" "}
          <span className="font-normal text-muted">
            ({plural(pending.length, "payout")}
            {pending.length ? `, ${peso(owed)}` : ""})
          </span>
        </h2>
        {pending.length === 0 ? (
          <EmptyState title="Nothing to send">
            A payout appears here the day after a trip with paid hikers ends.
          </EmptyState>
        ) : (
          <Card>
            <ul className="divide-y divide-line">
              {pending.map((p) => (
                <li
                  key={p.id}
                  className="grid gap-4 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,320px)] lg:items-center"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{p.operators?.name}</p>
                    <p className="truncate text-sm text-muted">
                      {p.expeditions?.title}
                      {p.expeditions &&
                        ` · ${dateRange(p.expeditions.start_date, p.expeditions.end_date)}`}
                    </p>
                  </div>
                  <div className="text-sm tabular-nums lg:text-right">
                    <p className="font-headline text-xl font-bold text-ink">
                      {peso(Number(p.net_php))}
                    </p>
                    <p className="text-xs text-muted">
                      {peso(Number(p.gross_php))} from {plural(p.hikers, "hiker")} −{" "}
                      {peso(Number(p.commission_php))} ({percent(p.commission_rate)}%)
                    </p>
                  </div>
                  <MarkPaidForm payoutId={p.id} amount={peso(Number(p.net_php))} />
                </li>
              ))}
            </ul>
          </Card>
        )}
      </section>

      {sent.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">Recently sent</h2>
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                    <th className="px-5 py-3 font-bold">Operator</th>
                    <th className="px-3 py-3 font-bold">Trip</th>
                    <th className="px-3 py-3 text-right font-bold">Sent</th>
                    <th className="px-5 py-3 font-bold">Reference</th>
                  </tr>
                </thead>
                <tbody className="tabular-nums">
                  {sent.map((p) => (
                    <tr key={p.id} className="border-b border-line last:border-0">
                      <td className="px-5 py-3 font-semibold text-ink">{p.operators?.name}</td>
                      <td className="px-3 py-3 text-muted">{p.expeditions?.title}</td>
                      <td className="px-3 py-3 text-right">
                        <span className="font-semibold text-ink">{peso(Number(p.net_php))}</span>
                        <span className="block text-xs text-muted">
                          {p.paid_at && dateTime(p.paid_at)}
                        </span>
                      </td>
                      <td className="px-5 py-3 font-mono text-xs">{p.paid_reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>
      )}

      <section>
        <h2 className="mb-1 text-lg font-semibold">Commission rates</h2>
        <p className="mb-3 text-sm text-muted">
          AkyatPH&apos;s share of what hikers pay, from 0% to 50%. A new rate applies to trips that
          end after it&apos;s saved; payouts already worked out keep theirs. Changes are logged.
        </p>
        <Card>
          <ul className="divide-y divide-line">
            {rates.map((t) => (
              <li
                key={t.operator_id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{t.operators?.name}</p>
                  {t.operators && <VerificationBadge status={t.operators.verification_status} />}
                </div>
                <CommissionForm
                  operatorId={t.operator_id}
                  name={t.operators?.name ?? "this operator"}
                  percent={percent(t.commission_rate)}
                />
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </>
  );
}
