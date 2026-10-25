"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Field } from "../login/field";
import { resetPassword, type ResetState } from "./actions";

const linkButton = "font-semibold text-primary hover:underline disabled:opacity-60";

export function ResetForm() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [state, formAction, pending] = useActionState<ResetState, FormData>(resetPassword, {
    step: "email",
    email: params.get("email") ?? "",
  });

  if (state.step === "done") {
    return (
      <div className="rounded-sheet border border-line bg-surface-elevated p-6 shadow-raised md:p-8">
        <h2 className="text-xl font-bold">Password changed</h2>
        <p className="mt-2 text-muted">You&apos;re signed in with your new password.</p>
        <Link
          href={next}
          className="mt-6 flex h-12 items-center justify-center rounded-full bg-primary font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          Continue
        </Link>
      </div>
    );
  }

  const onCode = state.step === "code";
  const e = state.fieldErrors ?? {};

  return (
    <div className="rounded-sheet border border-line bg-surface-elevated p-6 shadow-raised md:p-8">
      <p className="mb-5 text-muted">
        {onCode
          ? state.verified
            ? "Your code worked. Now pick a new password."
            : `If ${state.email} has an account, a code is on its way. It can take a minute; check spam too.`
          : "We'll email you a code to set a new password."}
      </p>

      <form action={formAction} className="flex flex-col gap-4">
        {onCode ? (
          <>
            <input type="hidden" name="email" value={state.email} />
            <input type="hidden" name="verified" value={state.verified ? "1" : ""} />
            {!state.verified && (
              <Field
                label="Code from the email"
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={10}
                placeholder="123456"
                defaultValue={state.code}
                errors={e.code}
              />
            )}
            <Field
              label="New password"
              name="password"
              type="password"
              minLength={8}
              autoComplete="new-password"
              placeholder="8+ characters"
              errors={e.password}
            />
          </>
        ) : (
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={state.email}
            errors={e.email}
          />
        )}

        {state.error && (
          <p role="alert" className="text-sm font-medium text-danger">
            {state.error}
          </p>
        )}
        {state.notice && (
          <p role="status" className="rounded-lg bg-primary-soft p-3 text-sm text-primary">
            {state.notice}
          </p>
        )}

        <button
          type="submit"
          name="intent"
          value={onCode ? "save" : "send"}
          disabled={pending}
          className="mt-2 h-12 rounded-full bg-primary font-semibold text-white transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {pending ? "One moment…" : onCode ? "Set new password" : "Send code"}
        </button>

        {onCode && !state.verified && (
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
            {/* formNoValidate: these don't need the code or password filled in. */}
            <button
              type="submit"
              name="intent"
              value="resend"
              formNoValidate
              disabled={pending}
              className={linkButton}
            >
              Send a new code
            </button>
            <button
              type="submit"
              name="intent"
              value="change-email"
              formNoValidate
              disabled={pending}
              className={linkButton}
            >
              Use a different email
            </button>
          </div>
        )}
      </form>

      <p className="mt-6 text-center text-sm text-muted">
        Remembered it?{" "}
        <Link href={`/login?next=${encodeURIComponent(next)}`} className={linkButton}>
          Sign in
        </Link>
      </p>
    </div>
  );
}

/** Only same-site relative paths, matching safeNextPath on the server. */
function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) {
    return "/";
  }
  return value;
}
