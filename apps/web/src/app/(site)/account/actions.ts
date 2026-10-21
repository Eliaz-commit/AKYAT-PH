"use server";

import { refresh } from "next/cache";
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
