import type { Metadata } from "next";
import { Suspense } from "react";
import { manilaToday } from "@akyatph/schemas";
import { ExpeditionTable } from "@/components/dashboard/expedition-table";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { requireOperator } from "@/lib/operator";
import { getExpeditions, toTableRow } from "@/lib/operator-data";
import { NewExpeditionButton } from "../new-expedition-button";

export const metadata: Metadata = { title: "Expeditions" };

export default function ExpeditionsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Expeditions" }]}
        title="Expeditions"
        description="Every trip you've set up. Open one for its manifest and permit."
        actions={
          <Suspense fallback={null}>
            <NewExpeditionButton />
          </Suspense>
        }
      />
      <PageBody>
        <Card>
          <Suspense fallback={<Skeleton className="m-5 h-72" />}>
            <ExpeditionList />
          </Suspense>
        </Card>
      </PageBody>
    </>
  );
}

async function ExpeditionList() {
  const { operator } = await requireOperator("/operator/expeditions");
  const today = manilaToday();
  const expeditions = await getExpeditions(operator.id);

  const isPast = (e: (typeof expeditions)[number]) =>
    e.status === "completed" || (e.status === "published" && e.end_date < today);
  // Soonest first, except past trips, which read best newest first.
  const ordered = [
    ...expeditions.filter((e) => !isPast(e)),
    ...expeditions.filter(isPast).reverse(),
  ];

  const rows = ordered.map((e) => {
    const tags: string[] = [];
    if (e.status === "draft") tags.push("drafts");
    if (e.status === "published" && e.end_date >= today) tags.push("upcoming");
    if (isPast(e)) tags.push("past");
    if (e.status === "cancelled") tags.push("cancelled");
    return toTableRow(e, tags);
  });

  return (
    <ExpeditionTable
      rows={rows}
      tabs={[
        { key: "upcoming", label: "Upcoming" },
        { key: "drafts", label: "Drafts" },
        { key: "past", label: "Past" },
        { key: "cancelled", label: "Cancelled" },
        { key: "all", label: "All" },
      ]}
      emptyTitle="Nothing here yet"
      emptyText="Create an expedition and it shows up under Drafts until you publish it."
    />
  );
}
