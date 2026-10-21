"use client";

import { useActionState, useState, useTransition } from "react";
import { X } from "lucide-react";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import { addGuide, removeGuide } from "../actions";

export function AddGuideForm() {
  const [state, formAction, pending] = useActionState(addGuide, {});
  const e = state.fieldErrors ?? {};
  return (
    // Keyed by the last success message so the fields clear after each guide is added.
    <form key={state.message} action={formAction} className="flex flex-col gap-4">
      <Field label="Full name" name="fullName" errors={e.fullName}>
        <input
          {...fieldInput("fullName", e.fullName)}
          required
          maxLength={120}
          className={inputClass}
        />
      </Field>
      <Field label="Accreditation no." name="accreditationNo" errors={e.accreditationNo}>
        <input
          {...fieldInput("accreditationNo", e.accreditationNo)}
          maxLength={60}
          className={inputClass}
        />
      </Field>
      <Field
        label="Association"
        name="association"
        errors={e.association}
        hint="Like the Ambangeg Mountain Guides Association."
      >
        <input
          {...fieldInput("association", e.association, true)}
          maxLength={120}
          className={inputClass}
        />
      </Field>
      <Field label="Phone" name="phone" errors={e.phone}>
        <input {...fieldInput("phone", e.phone)} type="tel" maxLength={20} className={inputClass} />
      </Field>
      <FormMessage error={state.error} message={state.message} />
      <button type="submit" disabled={pending} className={buttonClass("primary")}>
        {pending ? "Adding…" : "Add guide"}
      </button>
    </form>
  );
}

export function RemoveGuideButton({ guideId, name }: { guideId: string; name: string }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col items-end">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (window.confirm(`Remove ${name}? Trips they cleared keep their permit.`)) {
            startTransition(async () => setError((await removeGuide(guideId)).error));
          }
        }}
        className="rounded-lg p-2 text-muted hover:bg-red-50 hover:text-danger disabled:opacity-50"
        aria-label={`Remove ${name}`}
      >
        <X className="size-4" aria-hidden />
      </button>
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
