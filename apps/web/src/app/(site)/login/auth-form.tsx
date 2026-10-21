"use client";

import { useActionState, useState, type ComponentProps } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, signUp, type AuthFormState } from "./actions";

type Mode = "sign-in" | "sign-up";

export function AuthForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const linkExpired = params.get("error") === "link-expired";
  const [mode, setMode] = useState<Mode>("sign-in");

  return (
    <div className="rounded-sheet border border-line bg-surface-elevated p-6 shadow-raised md:p-8">
      <div className="mb-6 grid grid-cols-2 rounded-full bg-surface-sunken p-1 text-sm font-semibold">
        {(["sign-in", "sign-up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={`rounded-full py-2 transition-colors ${
              mode === m ? "bg-primary text-white" : "text-muted hover:text-body"
            }`}
          >
            {m === "sign-in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>
      {linkExpired && (
        <p role="alert" className="mb-4 rounded-lg bg-amber-soft p-3 text-sm text-amber-text">
          That link has expired. Sign in, or create your account again.
        </p>
      )}
      {next.startsWith("/operator/invite/") && (
        <p className="mb-4 rounded-lg bg-primary-soft p-3 text-sm text-primary">
          You&apos;re joining an operator&apos;s team. Sign in, or create an account, with the email
          address the owner invited.
        </p>
      )}
      {/* Keyed by mode so switching tabs starts a fresh form state. */}
      <ModeForm key={mode} mode={mode} next={next} />
    </div>
  );
}

function ModeForm({ mode, next }: { mode: Mode; next: string }) {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    mode === "sign-in" ? signIn : signUp,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="next" value={next} />
      {mode === "sign-up" && (
        <Field
          label="Full name"
          name="fullName"
          autoComplete="name"
          errors={state.fieldErrors?.fullName}
        />
      )}
      <Field
        label="Email"
        name="email"
        type="email"
        autoComplete="email"
        errors={state.fieldErrors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        minLength={8}
        autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
        errors={state.fieldErrors?.password}
      />

      {state.error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {state.error}
        </p>
      )}
      {state.message && (
        <p role="status" className="rounded-lg bg-primary-soft p-3 text-sm text-primary">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="mt-2 h-12 rounded-full bg-primary font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {pending ? "One moment…" : mode === "sign-in" ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}

function Field({
  label,
  errors,
  ...input
}: ComponentProps<"input"> & { label: string; name: string; errors?: string[] }) {
  const id = `field-${input.name}`;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-body">
        {label}
      </label>
      <input
        id={id}
        required
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? errorId : undefined}
        className="h-11 rounded-lg border border-input bg-white px-3 text-body outline-none focus:border-primary focus:ring-3 focus:ring-primary/15"
        {...input}
      />
      {errors && (
        <p id={errorId} className="text-xs text-danger">
          {errors.join(" ")}
        </p>
      )}
    </div>
  );
}
