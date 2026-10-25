"use client";

import { useActionState, useState, useTransition } from "react";
import { Check, Copy, Smartphone, X } from "lucide-react";
import { GUIDE_CODE_DAYS, formatGuideCode } from "@akyatph/schemas";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { Pill, buttonClass } from "@/components/dashboard/ui";
import {
  addGuide,
  createGuideCode,
  removeGuide,
  revokeGuideAccess,
  type FormState,
} from "../actions";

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

/**
 * App access for one guide: a code to give them, the code while it's waiting, or that they
 * use the app. `code` is only passed while it's still valid.
 */
export function GuideAppAccess({
  guideId,
  name,
  linked,
  code,
  until,
}: {
  guideId: string;
  name: string;
  linked: boolean;
  code: string | null;
  /** When the code stops working, already formatted. */
  until: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const [copied, setCopied] = useState(false);
  const run = (action: () => Promise<FormState>) =>
    startTransition(async () => setError((await action()).error));

  let body;
  if (linked) {
    body = (
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="success">
          <Smartphone className="size-3" aria-hidden /> Uses the app
        </Pill>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Take app access away from ${name}? They stop seeing your trips.`)) {
              run(() => revokeGuideAccess(guideId));
            }
          }}
          className="text-xs font-semibold text-muted hover:text-danger disabled:opacity-50"
        >
          Remove access
        </button>
      </div>
    );
  } else if (code) {
    const shown = formatGuideCode(code);
    body = (
      <div className="flex flex-col gap-1.5 rounded-xl bg-surface p-3">
        <p className="text-xs text-muted">App code for {name}</p>
        <div className="flex items-center gap-2">
          <span className="font-mono text-lg font-bold tracking-[0.12em] text-ink">{shown}</span>
          <button
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(shown);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              } catch {
                setError("Copy didn't work. Select the code instead.");
              }
            }}
            className="rounded-lg p-1.5 text-muted hover:bg-surface-sunken hover:text-primary"
            aria-label={copied ? "Copied" : `Copy the code for ${name}`}
          >
            {copied ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Copy className="size-4" aria-hidden />
            )}
          </button>
        </div>
        <p className="text-xs text-muted">
          They open AkyatPH, go to Profile, tap Guide trips, and type it in. It works once, until{" "}
          {until}.
        </p>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => revokeGuideAccess(guideId))}
          className="self-start text-xs font-semibold text-muted hover:text-danger disabled:opacity-50"
        >
          Cancel this code
        </button>
      </div>
    );
  } else {
    body = (
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => createGuideCode(guideId))}
        className={buttonClass("secondary", "sm")}
        title={`Makes a code they type into the app. It works for ${GUIDE_CODE_DAYS} days.`}
      >
        <Smartphone className="size-4" aria-hidden />
        {pending ? "Making a code…" : "Give app access"}
      </button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      {body}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
