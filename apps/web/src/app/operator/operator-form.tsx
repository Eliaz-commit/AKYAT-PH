"use client";

import { useActionState } from "react";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { Operator } from "@/lib/operator";
import type { FormState } from "./actions";

type Defaults = Partial<
  Pick<
    Operator,
    | "name"
    | "contact_email"
    | "contact_phone"
    | "dot_accreditation_no"
    | "mayors_permit_no"
    | "business_registration_no"
  >
>;

/** Operator sign-up and the Settings page share these fields. */
export function OperatorForm({
  action,
  defaults,
  submitLabel,
  readOnly = false,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults: Defaults;
  submitLabel: string;
  readOnly?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-6">
      <fieldset disabled={readOnly} className="grid gap-5 md:grid-cols-2">
        <legend className="sr-only">Business</legend>
        <Field label="Business name" name="name" errors={e.name} className="md:col-span-2">
          <input
            {...fieldInput("name", e.name)}
            defaultValue={defaults.name ?? ""}
            required
            autoComplete="organization"
            className={inputClass}
          />
        </Field>
        <Field label="Contact email" name="contactEmail" errors={e.contactEmail}>
          <input
            {...fieldInput("contactEmail", e.contactEmail)}
            type="email"
            defaultValue={defaults.contact_email ?? ""}
            required
            autoComplete="email"
            className={inputClass}
          />
        </Field>
        <Field label="Contact phone" name="contactPhone" errors={e.contactPhone}>
          <input
            {...fieldInput("contactPhone", e.contactPhone)}
            type="tel"
            defaultValue={defaults.contact_phone ?? ""}
            required
            placeholder="09171234567"
            autoComplete="tel"
            className={inputClass}
          />
        </Field>
      </fieldset>

      <fieldset disabled={readOnly} className="flex flex-col gap-5">
        <legend className="mb-1 font-headline text-lg font-semibold text-ink">
          Registration documents
        </legend>
        <p className="-mt-3 text-sm text-muted">
          AkyatPH checks these before your trips can go live. Tour operators need DOT accreditation
          before the LGU issues a permit to operate.
        </p>
        <div className="grid gap-5 md:grid-cols-3">
          <Field
            label="DOT accreditation no."
            name="dotAccreditationNo"
            errors={e.dotAccreditationNo}
          >
            <input
              {...fieldInput("dotAccreditationNo", e.dotAccreditationNo)}
              defaultValue={defaults.dot_accreditation_no ?? ""}
              required
              className={inputClass}
            />
          </Field>
          <Field label="Mayor's permit no." name="mayorsPermitNo" errors={e.mayorsPermitNo}>
            <input
              {...fieldInput("mayorsPermitNo", e.mayorsPermitNo)}
              defaultValue={defaults.mayors_permit_no ?? ""}
              required
              className={inputClass}
            />
          </Field>
          <Field
            label="DTI or SEC registration no."
            name="businessRegistrationNo"
            errors={e.businessRegistrationNo}
          >
            <input
              {...fieldInput("businessRegistrationNo", e.businessRegistrationNo)}
              defaultValue={defaults.business_registration_no ?? ""}
              required
              className={inputClass}
            />
          </Field>
        </div>
      </fieldset>

      <FormMessage error={state.error} message={state.message} />
      {!readOnly && (
        <div>
          <button type="submit" disabled={pending} className={buttonClass("primary")}>
            {pending ? "One moment…" : submitLabel}
          </button>
        </div>
      )}
    </form>
  );
}
