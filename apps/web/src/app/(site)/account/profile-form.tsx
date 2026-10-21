"use client";

import { useActionState } from "react";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import { updateProfile, type ProfileState } from "./actions";

export type ProfileDefaults = {
  fullName: string;
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

export function ProfileForm({ defaults }: { defaults: ProfileDefaults }) {
  const [state, formAction, pending] = useActionState<ProfileState, FormData>(updateProfile, {});
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Field label="Full name (as on ID)" name="fullName" errors={e.fullName}>
        <input
          {...fieldInput("fullName", e.fullName)}
          defaultValue={defaults.fullName}
          required
          autoComplete="name"
          maxLength={120}
          className={inputClass}
        />
      </Field>
      <Field label="Mobile number" name="phone" errors={e.phone}>
        <input
          {...fieldInput("phone", e.phone)}
          defaultValue={defaults.phone}
          type="tel"
          placeholder="09171234567"
          autoComplete="tel"
          className={inputClass}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Emergency contact"
          name="emergencyContactName"
          errors={e.emergencyContactName}
        >
          <input
            {...fieldInput("emergencyContactName", e.emergencyContactName)}
            defaultValue={defaults.emergencyContactName}
            maxLength={120}
            className={inputClass}
          />
        </Field>
        <Field
          label="Emergency contact number"
          name="emergencyContactPhone"
          errors={e.emergencyContactPhone}
        >
          <input
            {...fieldInput("emergencyContactPhone", e.emergencyContactPhone)}
            defaultValue={defaults.emergencyContactPhone}
            type="tel"
            placeholder="09171234567"
            className={inputClass}
          />
        </Field>
      </div>
      <FormMessage error={state.error} message={state.message} />
      <div>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? "Saving…" : "Save details"}
        </button>
      </div>
    </form>
  );
}
