"use client";

import { useActionState } from "react";
import { inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../../operator/actions";
import { markPayoutPaid, setCommission } from "../actions";

/** The transfer reference and a button; the row moves to "Sent" once it saves. */
export function MarkPaidForm({ payoutId, amount }: { payoutId: string; amount: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    (prev, formData) => markPayoutPaid(payoutId, prev, formData),
    {},
  );
  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        <label htmlFor={`ref-${payoutId}`} className="sr-only">
          Transfer reference for {amount}
        </label>
        <input
          id={`ref-${payoutId}`}
          name="reference"
          required
          maxLength={120}
          placeholder="Transfer reference"
          autoComplete="off"
          className={`${inputClass} h-9 min-w-0 font-mono text-sm`}
        />
        <button type="submit" disabled={pending} className={buttonClass("primary", "sm")}>
          {pending ? "Saving…" : "Mark sent"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}

/** An operator's commission, in percent. */
export function CommissionForm({
  operatorId,
  name,
  percent,
}: {
  operatorId: string;
  name: string;
  percent: number;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    (prev, formData) => setCommission(operatorId, prev, formData),
    {},
  );
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        <label htmlFor={`rate-${operatorId}`} className="sr-only">
          Commission for {name}, in percent
        </label>
        <input
          id={`rate-${operatorId}`}
          name="percent"
          type="number"
          min={0}
          max={50}
          step={0.5}
          defaultValue={percent}
          className={`${inputClass} h-9 w-20 text-right tabular-nums`}
        />
        <span className="text-sm text-muted">%</span>
        <button type="submit" disabled={pending} className={buttonClass("secondary", "sm")}>
          {pending ? "Saving…" : "Save"}
        </button>
      </div>
      {state.error ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {state.error}
        </p>
      ) : state.message ? (
        <p role="status" className="text-xs text-primary">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
