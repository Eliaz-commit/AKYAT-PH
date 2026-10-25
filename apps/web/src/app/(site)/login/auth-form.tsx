"use client";

import { useActionState, useState, type ComponentProps } from "react";
import { useSearchParams } from "next/navigation";
import { signIn, signInWithGoogle, signUp, type AuthFormState } from "./actions";

// Shown once the Google provider is switched on in Supabase (README, Google sign-in).
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true";

type Mode = "sign-in" | "sign-up";

export function AuthForm() {
  const params = useSearchParams();
  const next = params.get("next") ?? "/";
  const linkExpired = params.get("error") === "link-expired";
  const googleFailed = params.get("error") === "google";
  const accountDeleted = params.get("deleted") === "1";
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
      {accountDeleted && (
        <p role="status" className="mb-4 rounded-lg bg-primary-soft p-3 text-sm text-primary">
          Your account is deleted. Thanks for hiking with AkyatPH.
        </p>
      )}
      {linkExpired && (
        <p role="alert" className="mb-4 rounded-lg bg-amber-soft p-3 text-sm text-amber-text">
          That link has expired. Sign in, or create your account again.
        </p>
      )}
      {googleFailed && (
        <p role="alert" className="mb-4 rounded-lg bg-amber-soft p-3 text-sm text-amber-text">
          Google sign-in didn&apos;t finish. Try again, or use your email.
        </p>
      )}
      {next.startsWith("/operator/invite/") && (
        <p className="mb-4 rounded-lg bg-primary-soft p-3 text-sm text-primary">
          You&apos;re joining an operator&apos;s team. Sign in, or create an account, with the email
          address the owner invited.
        </p>
      )}
      {GOOGLE_ENABLED && (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <button
              type="submit"
              className="flex h-12 w-full items-center justify-center gap-3 rounded-full border-[1.5px] border-line-strong bg-white font-semibold text-body transition-colors hover:bg-surface-sunken"
            >
              <GoogleMark />
              Continue with Google
            </button>
          </form>
          <p className="my-5 flex items-center gap-3 text-xs font-semibold text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
            or with email
          </p>
        </>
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

/** Google's "G", in its brand colors, as Google's sign-in guidelines ask. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-5" aria-hidden>
      <path
        fill="#FFC107"
        d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
      />
      <path
        fill="#FF3D00"
        d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
      />
    </svg>
  );
}
