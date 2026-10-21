import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight } from "lucide-react";
import { manilaToday } from "@akyatph/schemas";
import { PERMIT_STEPS, PermitPill } from "@/components/dashboard/permit";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Skeleton } from "@/components/dashboard/ui";
import { dateRange, dayCount, plural } from "@/lib/format";
import { requireOperator } from "@/lib/operator";
import { getExpeditions } from "@/lib/operator-data";

export const metadata: Metadata = { title: "Permits" };

export default function PermitsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Permits" }]}
        title="Permit queue"
        description="Every upcoming trip whose permit is still moving, soonest first. Open one to record the next stage."
      />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Queue />
        </Suspense>
      </PageBody>
    </>
  );
}

async function Queue() {
  const { operator } = await requireOperator("/operator/permits");
  const today = manilaToday();
  const expeditions = await getExpeditions(operator.id, { upcomingOnly: true });

  const columns = PERMIT_STEPS.slice(0, 3).map((step) => ({
    ...step,
    trips: expeditions.filter((e) => e.permits?.stage === step.stage),
  }));
  const cleared = expeditions.filter((e) => e.permits?.stage === "cleared");

  if (columns.every((c) => c.trips.length === 0)) {
    return (
      <EmptyState title="Nothing in the queue">
        {cleared.length > 0
          ? `All ${plural(cleared.length, "upcoming trip")} are cleared to climb.`
          : "Permits for new expeditions start here at the LGU stage."}
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      {columns.map((col, i) => (
        <Card key={col.stage} className="flex flex-col">
          <div className="border-b border-line px-5 py-4">
            <p className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              Stage {i + 1} · {col.detail}
            </p>
            <h2 className="mt-1 text-lg font-semibold">
              {col.title}{" "}
              <span className="text-base font-normal text-muted">({col.trips.length})</span>
            </h2>
          </div>
          {col.trips.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No trips at this stage.</p>
          ) : (
            <ul className="divide-y divide-line">
              {col.trips.map((e) => {
                const days = dayCount(today, e.start_date) - 1;
                return (
                  <li key={e.id}>
                    <Link
                      href={`/operator/expeditions/${e.id}#permit`}
                      className="flex items-center gap-3 px-5 py-4 hover:bg-surface"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink">{e.title}</p>
                        <p className="text-sm text-muted">
                          {dateRange(e.start_date, e.end_date)} ·{" "}
                          <span className={days <= 7 ? "font-semibold text-terracotta" : ""}>
                            {days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`}
                          </span>
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          {plural(e.seats_taken, "hiker")} booked
                          {e.status === "draft" ? " · draft" : ""}
                        </p>
                      </div>
                      {e.permits && <PermitPill stage={e.permits.stage} />}
                      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      ))}
    </div>
  );
}
