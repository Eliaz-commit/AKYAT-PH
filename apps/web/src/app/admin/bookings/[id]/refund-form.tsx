"use client";

import { useActionState } from "react";
import { FormMessage, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../../../operator/actions";
import { refundBooking } from "../../actions";

export function RefundForm({ bookingId, paid }: { bookingId: string; paid: boolean }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    refundBooking.bind(null, bookingId),
    {},
  );
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        {paid
          ? "Cancels the booking, refunds the payment in full, and puts the seats back on sale."
          : "Cancels the unpaid hold and puts the seats back on sale."}{" "}
        The hiker sees your reason.
      </p>
      <label htmlFor="refund-reason" className="text-sm font-semibold text-body">
        Reason (kept in the audit log)
      </label>
      <textarea
        id="refund-reason"
        name="reason"
        required
        rows={2}
        maxLength={500}
        placeholder="Hiker was hospitalized; operator agreed to a full refund."
        className={`${inputClass} h-auto py-2`}
      />
      <FormMessage error={state.error} message={state.message} />
      <div>
        <button type="submit" disabled={pending} className={buttonClass("danger")}>
          {pending ? "Cancelling…" : paid ? "Cancel and refund" : "Cancel hold"}
        </button>
      </div>
    </form>
  );
}
