"use client";

import { useActionState, useState } from "react";
import type { Enums } from "@akyatph/db";
import { inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../../operator/actions";
import { decideOperator } from "../actions";

type Status = Enums<"operator_verification">;

// The choices for each state. Reasons are required to reject or suspend (audit log).
const CHOICES: Record<
  Status,
  { to: Status; label: string; variant: "primary" | "danger" | "secondary" }[]
> = {
  pending: [
    { to: "verified", label: "Verify", variant: "primary" },
    { to: "rejected", label: "Reject", variant: "danger" },
  ],
  verified: [{ to: "suspended", label: "Suspend", variant: "danger" }],
  suspended: [{ to: "verified", label: "Reinstate", variant: "primary" }],
  rejected: [{ to: "pending", label: "Reopen review", variant: "secondary" }],
};

export function DecisionButtons({
  operatorId,
  name,
  status,
}: {
  operatorId: string;
  name: string;
  status: Status;
}) {
  const [choice, setChoice] = useState<Status | null>(null);
  const needsReason = choice === "rejected" || choice === "suspended";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {CHOICES[status].map((c) => (
          <button
            key={c.to}
            type="button"
            onClick={() => setChoice(choice === c.to ? null : c.to)}
            aria-expanded={choice === c.to}
            className={buttonClass(c.variant, "sm")}
          >
            {c.label}
          </button>
        ))}
      </div>
      {choice && (
        <DecisionForm
          // Remount per choice so a failed reject doesn't leak its error into verify.
          key={choice}
          operatorId={operatorId}
          name={name}
          to={choice}
          needsReason={needsReason}
          onDone={() => setChoice(null)}
        />
      )}
    </div>
  );
}

function DecisionForm({
  operatorId,
  name,
  to,
  needsReason,
  onDone,
}: {
  operatorId: string;
  name: string;
  to: Status;
  needsReason: boolean;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    async (prev, formData) => {
      const result = await decideOperator(operatorId, to, prev, formData);
      if (!result.error) onDone();
      return result;
    },
    {},
  );
  const verb = { verified: "Verify", rejected: "Reject", suspended: "Suspend", pending: "Reopen" }[
    to
  ];

  return (
    <form action={formAction} className="flex flex-col gap-2 rounded-xl bg-surface p-3">
      <label htmlFor={`note-${operatorId}`} className="text-xs font-semibold text-body">
        {needsReason ? "Reason (kept in the audit log)" : "Note (optional, kept in the audit log)"}
      </label>
      <textarea
        id={`note-${operatorId}`}
        name="note"
        rows={2}
        maxLength={500}
        required={needsReason}
        placeholder={
          to === "verified"
            ? "DOT no. checked on the DOT accreditation list."
            : "DOT accreditation expired."
        }
        className={`${inputClass} h-auto py-2`}
      />
      {state.error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {state.error}
        </p>
      )}
      <div>
        <button
          type="submit"
          disabled={pending}
          className={buttonClass(
            to === "rejected" || to === "suspended" ? "danger" : "primary",
            "sm",
          )}
        >
          {pending ? "Saving…" : `${verb} ${name}`}
        </button>
      </div>
    </form>
  );
}
