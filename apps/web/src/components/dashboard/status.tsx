import type { BookingStatus } from "@akyatph/schemas";
import type { Enums } from "@akyatph/db";
import { Pill, type Tone } from "./ui";

// Operator wording for booking states (the mobile app words them for the hiker).
export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: Tone }> = {
  held: { label: "Unpaid hold", tone: "warning" },
  confirmed: { label: "Paid", tone: "success" },
  checked_in: { label: "Checked in", tone: "success" },
  completed: { label: "Completed", tone: "neutral" },
  expired: { label: "Hold expired", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
};

/** Bookings that hold seats on the trip. */
export const ACTIVE_BOOKING_STATUSES = ["held", "confirmed", "checked_in"] as const;
/** Bookings the operator has been paid for. */
export const PAID_BOOKING_STATUSES = ["confirmed", "checked_in", "completed"] as const;

export function BookingPill({ status }: { status: BookingStatus }) {
  const { label, tone } = BOOKING_STATUS[status];
  return <Pill tone={tone}>{label}</Pill>;
}

type ExpeditionStatus = Enums<"expedition_status">;

export function ExpeditionPill({
  status,
  seatsTaken,
  capacity,
}: {
  status: ExpeditionStatus;
  seatsTaken: number;
  capacity: number;
}) {
  if (status === "published") {
    const left = capacity - seatsTaken;
    if (left <= 0) return <Pill tone="warning">Full</Pill>;
    return <Pill tone="success">Open · {left} left</Pill>;
  }
  if (status === "draft") return <Pill tone="neutral">Draft</Pill>;
  if (status === "cancelled") return <Pill tone="danger">Cancelled</Pill>;
  return <Pill tone="neutral">Completed</Pill>;
}
