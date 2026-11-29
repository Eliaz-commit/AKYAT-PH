"use client";

import { useActionState, useState, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleAlert, CircleCheck, LoaderCircle, Users, type LucideIcon } from "lucide-react";
import { useFormStatus } from "react-dom";
import { signIn, signInWithGoogle, signUp, type AuthFormState } from "./actions";
import { Field } from "./field";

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
  const isSignIn = mode === "sign-in";

  return (
    <div className="w-full max-w-md">
      <div className="mb-7">
        <h1 className="min-w-0 text-3xl font-extrabold tracking-tight text-balance [overflow-wrap:anywhere] sm:text-4xl">
          {isSignIn ? "Welcome back." : "Create your account."}
        </h1>
        <p className="mt-2 max-w-md text-sm leading-6 text-muted" aria-live="polite">
          {isSignIn
            ? "Sign in to manage your climbs, bookings, and permit updates."
            : "Save trails, book guided climbs, and keep every trip detail together."}
        </p>
      </div>

      <div
        className="mb-6 grid grid-cols-2 rounded-xl border border-line bg-surface-sunken p-1 text-sm font-semibold"
        aria-label="Choose an account action"
      >
        {(["sign-in", "sign-up"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            aria-pressed={mode === m}
            className={`press min-h-11 whitespace-nowrap rounded-lg px-3 py-2 transition-[background-color,color,box-shadow,transform] disabled:cursor-not-allowed disabled:opacity-55 ${
              mode === m
                ? "bg-surface-elevated text-primary shadow-sm"
                : "text-muted hover:bg-surface-elevated/60 hover:text-body"
            }`}
          >
            {m === "sign-in" ? "Sign in" : "Create account"}
          </button>
        ))}
      </div>

      <div className="mb-5 space-y-3">
        {accountDeleted && (
          <Notice role="status" tone="success" icon={CircleCheck}>
            Your account is deleted. Thanks for hiking with AkyatPH.
          </Notice>
        )}
        {linkExpired && (
          <Notice role="alert" tone="warning" icon={CircleAlert}>
            That link has expired. Sign in, or create your account again.
          </Notice>
        )}
        {googleFailed && (
          <Notice role="alert" tone="warning" icon={CircleAlert}>
            Google sign-in didn&apos;t finish. Try again, or use your email.
          </Notice>
        )}
        {next.startsWith("/operator/invite/") && (
          <Notice tone="info" icon={Users}>
            You&apos;re joining an operator&apos;s team. Use the email address the owner invited.
          </Notice>
        )}
      </div>

      {GOOGLE_ENABLED && (
        <>
          <form action={signInWithGoogle}>
            <input type="hidden" name="next" value={next} />
            <GoogleButton />
          </form>
          <p className="my-5 flex items-center gap-3 text-xs font-semibold text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
            or with email
          </p>
        </>
      )}
      {/* Keyed by mode so switching tabs starts a fresh form state. */}
      <ModeForm key={mode} mode={mode} next={next} />

      <p className="mt-6 text-center text-xs leading-5 text-muted">
        See how AkyatPH handles your details in the{" "}
        <Link
          href="/privacy"
          className="whitespace-nowrap font-semibold text-primary hover:underline"
        >
          privacy notice
        </Link>
        .
      </p>
    </div>
  );
}

function ModeForm({ mode, next }: { mode: Mode; next: string }) {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(
    mode === "sign-in" ? signIn : signUp,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-3.5">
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
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        errors={state.fieldErrors?.email}
      />
      <Field
        label="Password"
        name="password"
        type="password"
        minLength={8}
        autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
        hint={mode === "sign-up" ? "Use at least 8 characters." : undefined}
        labelAction={
          mode === "sign-in" ? (
            <Link
              href={`/reset-password?next=${encodeURIComponent(next)}`}
              className="whitespace-nowrap font-semibold text-primary hover:underline"
            >
              Forgot password?
            </Link>
          ) : undefined
        }
        errors={state.fieldErrors?.password}
      />

      {state.error && (
        <Notice role="alert" tone="error" icon={CircleAlert}>
          {state.error}
        </Notice>
      )}
      {state.message && (
        <Notice role="status" tone="success" icon={CircleCheck}>
          {state.message}
        </Notice>
      )}

      <button
        type="submit"
        disabled={pending}
        aria-busy={pending}
        className="press mt-1 flex h-12 w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-primary px-4 font-semibold text-white transition-[background-color,transform] hover:bg-primary-hover active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending && (
          <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
        )}
        {pending ? "One moment…" : mode === "sign-in" ? "Sign in" : "Create account"}
      </button>
    </form>
  );
}

type NoticeProps = {
  children: ReactNode;
  icon: LucideIcon;
  role?: "alert" | "status";
  tone: "error" | "info" | "success" | "warning";
};

const noticeTone: Record<NoticeProps["tone"], string> = {
  error: "border-danger/20 bg-danger/5 text-danger",
  info: "border-primary/20 bg-primary-soft/55 text-primary",
  success: "border-primary/20 bg-primary-soft/55 text-primary",
  warning: "border-amber-border bg-amber-soft text-amber-text",
};

function Notice({ children, icon: Icon, role, tone }: NoticeProps) {
  return (
    <p
      role={role}
      className={`flex items-start gap-2.5 rounded-xl border p-3 text-sm leading-5 ${noticeTone[tone]}`}
    >
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

function GoogleButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="press flex h-12 w-full items-center justify-center gap-3 whitespace-nowrap rounded-xl border border-line-strong bg-surface-elevated px-4 font-semibold text-body transition-[background-color,transform] hover:bg-surface-sunken active:bg-surface-sunken disabled:cursor-not-allowed disabled:opacity-60"
    >
      {pending ? (
        <LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
      ) : (
        <GoogleMark />
      )}
      {pending ? "Connecting…" : "Continue with Google"}
    </button>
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
