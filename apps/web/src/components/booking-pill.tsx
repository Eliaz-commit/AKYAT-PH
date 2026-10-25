import type { BookingStatus } from "@akyatph/schemas";

// The hiker's wording for booking states, same as the mobile app. Operators see their own
// wording (components/dashboard/status.tsx).
export const HIKER_BOOKING_STATUS: Record<BookingStatus, { label: string; className: string }> = {
  held: { label: "Awaiting payment", className: "bg-amber-soft text-amber-text" },
  confirmed: { label: "Confirmed", className: "bg-primary-soft text-primary" },
  checked_in: { label: "Checked in", className: "bg-primary-soft text-primary" },
  completed: { label: "Completed", className: "bg-surface-sunken text-muted" },
  expired: { label: "Hold expired", className: "bg-surface-sunken text-muted" },
  cancelled: { label: "Cancelled", className: "bg-red-50 text-danger" },
  refunded: { label: "Refunded", className: "bg-surface-sunken text-muted" },
};

export function BookingPill({ status }: { status: BookingStatus }) {
  const { label, className } = HIKER_BOOKING_STATUS[status];
  return (
    <span
      className={`enter-fade inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.04em] whitespace-nowrap uppercase ${className}`}
    >
      {label}
    </span>
  );
}
