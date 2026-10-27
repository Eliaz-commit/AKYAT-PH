"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { profileInputSchema } from "@akyatph/schemas";
import { requireUser } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export type ProfileState = {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

const optional = (value: FormDataEntryValue | null) => String(value ?? "").trim() || undefined;

/** The hiker's own details, which pre-fill the booker on new bookings. */
export async function updateProfile(
  _prev: ProfileState,
  formData: FormData,
): Promise<ProfileState> {
  const user = await requireUser("/account");
  const parsed = profileInputSchema.safeParse({
    fullName: formData.get("fullName"),
    phone: optional(formData.get("phone")),
    emergencyContactName: optional(formData.get("emergencyContactName")),
    emergencyContactPhone: optional(formData.get("emergencyContactPhone")),
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      phone: parsed.data.phone ?? null,
      emergency_contact_name: parsed.data.emergencyContactName ?? null,
      emergency_contact_phone: parsed.data.emergencyContactPhone ?? null,
    })
    .eq("id", user.id);
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: "Saved. New bookings start with these details." };
}

export type DeleteAccountState = { error?: string };

/** The word the hiker types to confirm (DeleteAccount asks for the same). */
const DELETE_WORD = "DELETE";

/**
 * Deletes the signed-in account. delete_my_account() checks what blocks it and erases the
 * data; storage files can't be deleted from SQL, so the plant and post photos go first, through the
 * Storage API (the owner may delete their own folder).
 */
export async function deleteAccount(
  _prev: DeleteAccountState,
  formData: FormData,
): Promise<DeleteAccountState> {
  const user = await requireUser("/account");
  if (
    String(formData.get("confirm") ?? "")
      .trim()
      .toUpperCase() !== DELETE_WORD
  ) {
    return { error: `Type ${DELETE_WORD} to confirm.` };
  }

  const supabase = await createClient();
  const { data: blockers } = await supabase.rpc("account_deletion_blockers");
  if (blockers?.length) return { error: errorMessage({ hint: hintFor(blockers[0].reason) }) };

  if (!(await removeFolder(supabase, "plant-photos", user.id))) {
    return { error: "Your plant photos couldn't be deleted, so nothing was. Try again." };
  }
  if (!(await removeFolder(supabase, "post-photos", user.id))) {
    return { error: "Your post photos couldn't be deleted, so nothing was. Try again." };
  }
  const { error } = await supabase.rpc("delete_my_account");
  if (error) return { error: errorMessage(error) };

  // The account is gone; drop the session cookies without asking the server.
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login?deleted=1");
}

function hintFor(reason: string): string {
  return reason === "paid_booking" ? "account_has_paid_booking" : "account_only_owner";
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** Empties <bucket>/<user id>/. False if a file couldn't be deleted. */
async function removeFolder(
  supabase: Supabase,
  bucketId: string,
  userId: string,
): Promise<boolean> {
  const bucket = supabase.storage.from(bucketId);
  // A page at a time; files that refuse to go stop the loop instead of spinning on it.
  for (let page = 0; page < 20; page++) {
    const { data: files, error } = await bucket.list(userId, { limit: 100 });
    if (error) return false;
    if (files.length === 0) return true;
    const { error: removeError } = await bucket.remove(files.map((f) => `${userId}/${f.name}`));
    if (removeError) return false;
  }
  return false;
}
