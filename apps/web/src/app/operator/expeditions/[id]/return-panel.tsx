import { CircleCheck, Footprints, OctagonAlert } from "lucide-react";
import { Card } from "@/components/dashboard/ui";
import { createClient } from "@/lib/supabase/server";
import { ReturnButton } from "./return-button";

const clock = (iso: string) =>
  new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

/**
 * The group on the trail: shown once someone is checked in. Staff or the guide check the
 * group out when everyone is back; two hours past the planned return without it, the
 * team, the guide, and AkyatPH admins are alerted.
 */
export async function ReturnPanel({ expeditionId }: { expeditionId: string }) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("trip_return_status", { p_expedition: expeditionId });
  const s = data?.[0];
  if (!s || (s.checked_in === 0 && !s.returned_at)) return null;

  if (s.returned_at) {
    return (
      <Card className="flex flex-wrap items-center gap-3 border-primary-soft bg-primary-soft/40 p-5">
        <CircleCheck className="size-6 text-primary" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">Group checked out</p>
          <p className="text-sm text-body">Back safe · {clock(s.returned_at)}</p>
        </div>
        <ReturnButton expeditionId={expeditionId} returned />
      </Card>
    );
  }

  const overdue = !!s.overdue_alerted_at;
  return (
    <Card
      className={`flex flex-wrap items-center gap-3 p-5 ${overdue ? "border-red-200 bg-red-50" : ""}`}
    >
      {overdue ? (
        <OctagonAlert className="size-6 text-danger" aria-hidden />
      ) : (
        <Footprints className="size-6 text-primary" aria-hidden />
      )}
      <div className="min-w-0 flex-1">
        <p className={`font-semibold ${overdue ? "text-danger" : "text-ink"}`}>
          {overdue ? "Overdue: no check-out yet" : "Group on the trail"}
        </p>
        <p className="text-sm text-body">
          {s.checked_in} {s.checked_in === 1 ? "booking" : "bookings"} checked in · due back by{" "}
          {clock(s.return_deadline)}
          {overdue ? ". Call the guide now." : ""}
        </p>
      </div>
      <ReturnButton expeditionId={expeditionId} returned={false} />
    </Card>
  );
}
