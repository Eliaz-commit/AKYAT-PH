"use server";

import { refresh } from "next/cache";
import { signInSchema } from "@akyatph/schemas";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { siteUrl } from "@/lib/supabase/env";

// Changing the sign-in email and password from the account page. Forgotten passwords go
// through /reset-password instead.

export type SecurityState = {
  error?: string;
  message?: string;
  /** What the hiker typed, so a mistake doesn't make them retype it. */
  email?: string;
  fieldErrors?: Partial<Record<"email" | "current" | "password", string[]>>;
};

const emailSchema = signInSchema.shape.email;
const passwordSchema = signInSchema.shape.password;

/** Supabase auth errors carry an HTTP status; 429 means too many emails or tries. */
function tooMany(error: { status?: number }) {
  return error.status === 429;
}

/**
 * Sets a new password. Accounts that already have one confirm it first, so someone at an
 * unlocked laptop can't lock the owner out. Google-only accounts have none yet and can
 * add one, which lets them sign in with their email too.
 */
export async function changePassword(
  _prev: SecurityState,
  formData: FormData,
): Promise<SecurityState> {
  const user = await requireUser("/account");
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const hasPassword = data.user?.identities?.some((i) => i.provider === "email") ?? false;

  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) {
    return { fieldErrors: { password: [password.error.issues[0]?.message ?? "Too short"] } };
  }

  if (hasPassword) {
    const current = String(formData.get("current") ?? "");
    if (!current) return { fieldErrors: { current: ["Enter your current password."] } };
    if (!user.email) return { error: "Your account has no email to check the password against." };
    const { error } = await supabase.auth.signInWithPassword({
      email: user.email,
      password: current,
    });
    if (error) {
      return tooMany(error)
        ? { error: "Too many tries. Wait a few minutes, then try again." }
        : { fieldErrors: { current: ["That isn't your current password."] } };
    }
  }

  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) {
    if (error.code === "same_password") {
      return { fieldErrors: { password: ["Pick a password different from your current one."] } };
    }
    if (error.code === "weak_password") {
      return {
        fieldErrors: { password: ["That password is too easy to guess. Try a longer one."] },
      };
    }
    return { error: "Your new password didn't save. Try again." };
  }
  refresh();
  return {
    message: hasPassword
      ? "Password changed."
      : "Password added. You can now sign in with your email and this password too.",
  };
}

/**
 * Starts an email change. Supabase emails a confirmation link; with secure email change on
 * (its default), both the current and the new address get one and both must be opened.
 * The links land on /auth/confirm, which finishes the change.
 */
export async function changeEmail(
  _prev: SecurityState,
  formData: FormData,
): Promise<SecurityState> {
  const user = await requireUser("/account");
  const raw = String(formData.get("email") ?? "").trim();
  const email = emailSchema.safeParse(raw);
  if (!email.success) return { email: raw, fieldErrors: { email: ["Enter a valid email."] } };
  if (email.data.toLowerCase() === user.email?.toLowerCase()) {
    return { email: raw, fieldErrors: { email: ["That's already your email."] } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser(
    { email: email.data },
    { emailRedirectTo: `${siteUrl()}/auth/confirm?next=${encodeURIComponent("/account")}` },
  );
  if (error) {
    if (error.code === "email_exists") {
      return { email: raw, fieldErrors: { email: ["Another account already uses that email."] } };
    }
    return {
      email: raw,
      error: tooMany(error)
        ? "Too many emails just now. Wait a few minutes, then try again."
        : "The confirmation email didn't send. Try again.",
    };
  }
  refresh();
  return {
    message: `Almost done. Open the link we sent to ${email.data}. If a link also arrives at ${user.email}, open that one too.`,
  };
}
