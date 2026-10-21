import { plural } from "@/lib/format";

/** Same wording as the mobile app: "Full", "Last seat!", "Only 3 seats left!", "8 seats open". */
export function SeatsBadge({ left }: { left: number }) {
  if (left <= 0) {
    return (
      <span className="inline-flex items-center rounded-full bg-surface-sunken px-2.5 py-1 text-xs font-bold text-muted">
        Full
      </span>
    );
  }
  const low = left <= 3;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${
        low ? "bg-red-50 text-danger" : "bg-primary-soft text-primary"
      }`}
    >
      <span
        className={`size-1.5 rounded-full ${low ? "bg-danger" : "bg-primary-hover"}`}
        aria-hidden
      />
      {low
        ? left === 1
          ? "Last seat!"
          : `Only ${left} seats left!`
        : `${plural(left, "seat")} open`}
    </span>
  );
}
