"use server";

import { signInSchema } from "@akyatph/schemas";
import { createClient } from "@/lib/supabase/server";

// Password reset by emailed code, the same flow as the mobile app. The Reset Password
// email template has to show {{ .Token }} (README, Password reset).

export type ResetState = {
  step: "email" | "code" | "done";
  email?: string;
  /** Kept so a password mistake doesn't make the hiker retype the code. */
  code?: string;
  /** The code already worked and signed them in; only the new password is left. */
  verified?: boolean;
  error?: string;
  notice?: string;
  fieldErrors?: Partial<Record<"email" | "code" | "password", string[]>>;
};

const emailSchema = signInSchema.shape.email;
const passwordSchema = signInSchema.shape.password;

/** Supabase auth errors carry an HTTP status; 429 means too many emails or tries. */
function tooMany(error: { status?: number }) {
  return error.status === 429;
}

/**
 * One action for every step, picked by the submit button's `intent`:
 * "send" emails a code, "resend" emails another, "change-email" goes back,
 * and "save" checks the code and sets the new password.
 */
export async function resetPassword(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const intent = formData.get("intent");
  const rawEmail = String(formData.get("email") ?? "").trim();

  if (intent === "change-email") return { step: "email", email: rawEmail };

  if (intent === "send" || intent === "resend") {
    const email = emailSchema.safeParse(rawEmail);
    if (!email.success) {
      return {
        step: "email",
        email: rawEmail,
        fieldErrors: { email: ["Enter the email you signed up with."] },
      };
    }
    const supabase = await createClient();
    const { error } = await supabase.auth.resetPasswordForEmail(email.data);
    if (error) {
      return {
        step: intent === "resend" ? "code" : "email",
        email: email.data,
        error: tooMany(error)
          ? "Too many emails just now. Wait a few minutes, then try again."
          : "The email didn't send. Try again.",
      };
    }
    // Same answer whether or not the email has an account, so the form can't be used
    // to find out who's signed up.
    return {
      step: "code",
      email: email.data,
      notice: intent === "resend" ? "We sent a new code." : undefined,
    };
  }

  if (intent !== "save") return { step: "email" };

  const verified = formData.get("verified") === "1";
  const code = String(formData.get("code") ?? "").replace(/\s/g, "");
  const back = { step: "code" as const, email: rawEmail, verified };

  // Check the password before spending the code, which only works once.
  const password = passwordSchema.safeParse(formData.get("password"));
  if (!password.success) {
    return {
      ...back,
      code,
      fieldErrors: { password: [password.error.issues[0]?.message ?? "Too short"] },
    };
  }
  if (!verified && !/^\d{6,10}$/.test(code)) {
    return { ...back, fieldErrors: { code: ["Enter the code from the email."] } };
  }

  const supabase = await createClient();
  if (!verified) {
    const { error } = await supabase.auth.verifyOtp({
      email: rawEmail,
      token: code,
      type: "recovery",
    });
    if (error) {
      return {
        ...back,
        error: tooMany(error)
          ? "Too many tries. Wait a few minutes, then send a new code."
          : "That code is wrong or has expired. Check the email, or send a new code.",
      };
    }
  }

  const { error } = await supabase.auth.updateUser({ password: password.data });
  if (error) {
    return {
      ...back,
      verified: true,
      fieldErrors: {
        password: [
          error.code === "same_password"
            ? "Pick a password different from your old one."
            : error.code === "weak_password"
              ? "That password is too easy to guess. Try a longer one."
              : "Your new password didn't save. Try again.",
        ],
      },
    };
  }
  return { step: "done", email: rawEmail };
}
