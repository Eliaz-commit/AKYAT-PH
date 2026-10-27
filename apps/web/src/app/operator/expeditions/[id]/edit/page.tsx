import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { toManilaClock, type ItineraryStep } from "@akyatph/schemas";
import { Pill, Skeleton } from "@/components/dashboard/ui";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { requireOperator } from "@/lib/operator";
import { getTrailOptions } from "@/lib/operator-data";
import { createClient } from "@/lib/supabase/server";
import { saveExpedition } from "../../../actions";
import { ExpeditionForm, type ExpeditionDefaults } from "../../expedition-form";

export const metadata: Metadata = { title: "Edit expedition" };

export default function EditExpeditionPage({
  params,
}: PageProps<"/operator/expeditions/[id]/edit">) {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-[720px]" />}>
      <EditExpedition params={params} />
    </Suspense>
  );
}

/** A timestamp as a datetime-local value in Manila time. */
function toLocalInput(timestamp: string | null): string {
  return timestamp ? toManilaClock(timestamp).toISOString().slice(0, 16) : "";
}

async function EditExpedition({
  params,
}: Pick<PageProps<"/operator/expeditions/[id]/edit">, "params">) {
  const { id } = await params;
  const { operator, role } = await requireOperator(`/operator/expeditions/${id}/edit`);
  // Owners set up trips; staff see the trip read-only on its page.
  if (role !== "owner") redirect(`/operator/expeditions/${id}`);
  const supabase = await createClient();
  const [{ data: e }, trails] = await Promise.all([
    supabase
      .from("expeditions")
      .select(
        "id, trail_id, title, start_date, end_date, capacity, min_participants, price_php, meeting_point, meeting_at, return_by, inclusions, itinerary, status",
      )
      .eq("id", id)
      .eq("operator_id", operator.id)
      .maybeSingle(),
    getTrailOptions(),
  ]);
  if (!e) notFound();
  // Published trips have bookings priced and dated against them, so only drafts are edited here.
  if (e.status !== "draft") redirect(`/operator/expeditions/${id}`);

  const defaults: ExpeditionDefaults = {
    trailId: e.trail_id,
    title: e.title,
    startDate: e.start_date,
    endDate: e.end_date,
    capacity: String(e.capacity),
    minParticipants: String(e.min_participants),
    pricePhp: String(Number(e.price_php)),
    meetingPoint: e.meeting_point ?? "",
    meetingAt: toLocalInput(e.meeting_at),
    returnBy: toLocalInput(e.return_by),
    inclusions: e.inclusions,
    itinerary: Array.isArray(e.itinerary) ? (e.itinerary as ItineraryStep[]) : [],
  };

  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/operator", label: "Operator" },
          { href: "/operator/expeditions", label: "Expeditions" },
          { href: `/operator/expeditions/${id}`, label: e.title },
          { label: "Edit" },
        ]}
        title="Edit expedition"
        badges={<Pill tone="neutral">Draft</Pill>}
      />
      <PageBody>
        <ExpeditionForm
          action={saveExpedition.bind(null, id)}
          trails={trails}
          defaults={defaults}
          editing
          verified={operator.verification_status === "verified"}
          operatorName={operator.name}
        />
      </PageBody>
    </>
  );
}
