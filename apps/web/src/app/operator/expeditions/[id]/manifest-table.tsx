"use client";

import { useState, useTransition } from "react";
import { Check, ExternalLink, UserCheck } from "lucide-react";
import type { BookingStatus, ClearanceStatus } from "@akyatph/schemas";
import { BookingPill } from "@/components/dashboard/status";
import { EmptyState, Pill, buttonClass, type Tone } from "@/components/dashboard/ui";
import { initials, meetingTime } from "@/lib/format";
import { checkInBooking, reviewClearance, type FormState } from "../../actions";

type Clearance = { id: string; status: ClearanceStatus; hasFile: boolean } | null;

export type ManifestRow = {
  participantId: string;
  bookingId: string;
  reference: string;
  bookingStatus: BookingStatus;
  isBooker: boolean;
  name: string;
  age: number;
  phone: string | null;
  emergency: string;
  medical: Clearance;
  orientation: Clearance;
  fees: Clearance;
  holdExpiresAt: string | null;
};

const FILTERS = [
  { key: "all", label: "All", test: () => true },
  {
    key: "missing",
    label: "Missing medical",
    test: (r: ManifestRow) => r.medical?.status === "missing" || r.medical?.status === "rejected",
  },
  {
    key: "review",
    label: "To review",
    test: (r: ManifestRow) => r.medical?.status === "submitted",
  },
  { key: "unpaid", label: "Unpaid holds", test: (r: ManifestRow) => r.bookingStatus === "held" },
] as const;

const MEDICAL: Record<ClearanceStatus, { label: string; tone: Tone }> = {
  missing: { label: "Missing", tone: "danger" },
  submitted: { label: "To review", tone: "warning" },
  verified: { label: "Verified", tone: "success" },
  rejected: { label: "Re-upload asked", tone: "danger" },
};

/** Runs a server action from a button, keeping its pending state and error. */
function useRowAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const run = (action: () => Promise<FormState>) =>
    startTransition(async () => {
      const result = await action();
      setError(result.error);
    });
  return { pending, error, run };
}

export function ManifestTable({ rows, canCheckIn }: { rows: ManifestRow[]; canCheckIn: boolean }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["key"]>("all");
  const test = FILTERS.find((f) => f.key === filter)!.test;
  const shown = rows.filter(test);

  if (rows.length === 0) {
    return (
      <div className="p-5">
        <EmptyState title="No hikers yet">
          Bookings land here the moment a hiker holds a seat.
        </EmptyState>
      </div>
    );
  }

  return (
    <>
      <div className="flex flex-wrap gap-2 px-5 pt-4 pb-3" role="group" aria-label="Filter hikers">
        {FILTERS.map((f) => {
          const count = rows.filter(f.test).length;
          if (f.key !== "all" && count === 0) return null;
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={filter === f.key}
              onClick={() => setFilter(f.key)}
              className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                filter === f.key
                  ? "bg-primary text-white"
                  : f.key === "missing"
                    ? "bg-red-50 text-danger hover:bg-red-100"
                    : f.key === "review" || f.key === "unpaid"
                      ? "bg-amber-soft text-amber-text hover:bg-amber-border/60"
                      : "bg-surface-sunken text-body hover:bg-line"
              }`}
            >
              {f.label} {count}
            </button>
          );
        })}
      </div>
      <div className="overflow-x-auto border-t border-line">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead>
            <tr className="border-b border-line text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              <th className="px-5 py-3 font-bold">Hiker</th>
              <th className="px-3 py-3 font-bold">Age</th>
              <th className="px-3 py-3 font-bold">Booking</th>
              <th className="px-3 py-3 font-bold">Medical certificate</th>
              <th className="px-3 py-3 font-bold">Orientation</th>
              <th className="px-3 py-3 font-bold">Fees</th>
              <th className="px-3 py-3 font-bold">Check-in</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <Row
                key={r.participantId}
                row={r}
                // The check-in button sits on the first row of each booking.
                firstOfBooking={shown.findIndex((x) => x.bookingId === r.bookingId) === i}
                canCheckIn={canCheckIn}
              />
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Row({
  row: r,
  firstOfBooking,
  canCheckIn,
}: {
  row: ManifestRow;
  firstOfBooking: boolean;
  canCheckIn: boolean;
}) {
  const medical = useRowAction();
  const checkIn = useRowAction();
  const error = medical.error ?? checkIn.error;

  return (
    <tr className="border-b border-line align-top last:border-0">
      <td className="px-5 py-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
            {initials(r.name)}
          </span>
          <div className="min-w-0">
            <p className="font-semibold text-ink">
              {r.name}
              {r.isBooker && (
                <span className="ml-2 rounded bg-surface-sunken px-1.5 py-0.5 text-[10px] font-bold text-muted uppercase">
                  Booker
                </span>
              )}
            </p>
            {r.phone && <p className="text-xs text-muted">{r.phone}</p>}
            <p className="text-xs text-muted">Emergency: {r.emergency}</p>
            {error && (
              <p role="alert" className="mt-1 text-xs font-medium text-danger">
                {error}
              </p>
            )}
          </div>
        </div>
      </td>
      <td className="px-3 py-4 text-body">{r.age}</td>
      <td className="px-3 py-4">
        <p className="font-mono text-xs text-body">{r.reference}</p>
        <div className="mt-1.5">
          <BookingPill status={r.bookingStatus} />
        </div>
        {r.bookingStatus === "held" && r.holdExpiresAt && (
          <p className="mt-1 text-xs text-muted">Hold ends {meetingTime(r.holdExpiresAt)}</p>
        )}
      </td>
      <td className="px-3 py-4">
        {r.medical && (
          <div className="flex flex-col items-start gap-2">
            <Pill tone={MEDICAL[r.medical.status].tone}>{MEDICAL[r.medical.status].label}</Pill>
            <div className="flex flex-wrap items-center gap-1.5">
              {r.medical.hasFile && (
                <a
                  href={`/operator/clearances/${r.medical.id}/file`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  View file
                  <ExternalLink className="size-3" aria-hidden />
                </a>
              )}
              {r.medical.status === "submitted" && (
                <>
                  <button
                    type="button"
                    disabled={medical.pending}
                    onClick={() => medical.run(() => reviewClearance(r.medical!.id, "verified"))}
                    className={buttonClass("primary", "sm")}
                  >
                    Verify
                  </button>
                  <button
                    type="button"
                    disabled={medical.pending}
                    onClick={() => medical.run(() => reviewClearance(r.medical!.id, "rejected"))}
                    className={buttonClass("danger", "sm")}
                  >
                    Ask again
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </td>
      <td className="px-3 py-4">
        <ChecklistToggle clearance={r.orientation} label="orientation" />
      </td>
      <td className="px-3 py-4">
        <ChecklistToggle clearance={r.fees} label="fees" />
      </td>
      <td className="px-3 py-4">
        {r.bookingStatus === "checked_in" ? (
          <Pill tone="success">
            <UserCheck className="size-3" aria-hidden /> In
          </Pill>
        ) : firstOfBooking && r.bookingStatus === "confirmed" ? (
          <button
            type="button"
            disabled={checkIn.pending || !canCheckIn}
            onClick={() => checkIn.run(() => checkInBooking(r.bookingId))}
            title={canCheckIn ? undefined : "Opens the day before the trip, once the permit clears"}
            className={buttonClass("secondary", "sm")}
          >
            Check in
          </button>
        ) : null}
      </td>
    </tr>
  );
}

/** Orientation attended, fees paid: the operator ticks these off by hand. */
function ChecklistToggle({ clearance, label }: { clearance: Clearance; label: string }) {
  const { pending, error, run } = useRowAction();
  if (!clearance) return null;
  const done = clearance.status === "verified";
  return (
    <div>
      <button
        type="button"
        disabled={pending}
        aria-pressed={done}
        aria-label={done ? `Undo ${label}` : `Mark ${label} done`}
        onClick={() => run(() => reviewClearance(clearance.id, done ? "missing" : "verified"))}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
          done
            ? "border-primary bg-primary-soft text-primary"
            : "border-line-strong text-muted hover:border-primary hover:text-primary"
        }`}
      >
        {done && <Check className="size-3.5" aria-hidden />}
        {done ? "Done" : "Mark done"}
      </button>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
    </div>
  );
}
