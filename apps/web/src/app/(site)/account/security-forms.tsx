"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import { changeEmail, changePassword, type SecurityState } from "./security-actions";

/** The account page's "Sign-in and security" section: email, then password. */
export function SecurityForms({
  email,
  pendingEmail,
  hasPassword,
  hasGoogle,
  notice,
}: {
  email: string;
  /** A new address waiting for its confirmation link to be opened. */
  pendingEmail: string | null;
  hasPassword: boolean;
  hasGoogle: boolean;
  /** Set when the hiker comes back from one of two email-change links. */
  notice: string | null;
}) {
  return (
    <section className="rounded-card border border-line bg-surface-elevated p-6">
      <h2 className="text-xl font-semibold">Sign-in and security</h2>
      <p className="mt-1 mb-5 text-sm text-muted">
        {hasGoogle && hasPassword
          ? "You can sign in with Google or with your email and password."
          : hasGoogle
            ? "You sign in with Google. Add a password to also sign in with your email."
            : "You sign in with your email and password."}
      </p>
      <div className="flex flex-col gap-8">
        <EmailForm email={email} pendingEmail={pendingEmail} notice={notice} />
        <div className="border-t border-line" />
        <PasswordForm email={email} hasPassword={hasPassword} />
      </div>
    </section>
  );
}

function EmailForm({
  email,
  pendingEmail,
  notice,
}: {
  email: string;
  pendingEmail: string | null;
  notice: string | null;
}) {
  const [state, formAction, pending] = useActionState<SecurityState, FormData>(changeEmail, {});
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div>
        <h3 className="font-semibold text-ink">Email</h3>
        <p className="text-sm text-muted">
          Now <span className="font-medium text-body">{email}</span>. Booking updates and sign-in
          links go here.
        </p>
      </div>
      {notice && <FormMessage message={notice} />}
      {pendingEmail && !state.message && (
        <p className="rounded-lg bg-amber-soft p-3 text-sm text-amber-text">
          Waiting for you to confirm <span className="font-semibold">{pendingEmail}</span>. Open the
          link in that inbox to finish the change.
        </p>
      )}
      <Field label="New email" name="email" errors={e.email}>
        <input
          {...fieldInput("email", e.email)}
          type="email"
          required
          autoComplete="email"
          defaultValue={state.email}
          className={inputClass}
        />
      </Field>
      <FormMessage error={state.error} message={state.message} />
      <div>
        <button type="submit" disabled={pending} className={buttonClass("secondary")}>
          {pending ? "Sending…" : "Change email"}
        </button>
      </div>
    </form>
  );
}

function PasswordForm({ email, hasPassword }: { email: string; hasPassword: boolean }) {
  const [state, formAction, pending] = useActionState<SecurityState, FormData>(changePassword, {});
  const e = state.fieldErrors ?? {};
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <h3 className="font-semibold text-ink">{hasPassword ? "Password" : "Add a password"}</h3>
      {/* Lets password managers tie the new password to this account. */}
      <input type="hidden" name="username" autoComplete="username" value={email} />
      <div className="grid gap-4 sm:grid-cols-2">
        {hasPassword && (
          <Field
            label="Current password"
            name="current"
            errors={e.current}
            hint={
              <Link href="/reset-password?next=/account" className="text-primary hover:underline">
                Forgot it?
              </Link>
            }
          >
            <input
              {...fieldInput("current", e.current, true)}
              type="password"
              required
              autoComplete="current-password"
              className={inputClass}
            />
          </Field>
        )}
        <Field label="New password" name="password" errors={e.password} hint="8+ characters">
          <input
            {...fieldInput("password", e.password, true)}
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            className={inputClass}
          />
        </Field>
      </div>
      <FormMessage error={state.error} message={state.message} />
      <div>
        <button type="submit" disabled={pending} className={buttonClass("secondary")}>
          {pending ? "Saving…" : hasPassword ? "Change password" : "Add password"}
        </button>
      </div>
    </form>
  );
}
