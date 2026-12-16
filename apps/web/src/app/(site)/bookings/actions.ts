"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { holdSeatsInputSchema, type HoldSeatsInput } from "@akyatph/schemas";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

// The hiker's booking actions. hold_seats(), mock_pay(), create-checkout, cancel_booking(),
// and submit_medical_clearance() check who's calling; these only pass the input along.

export type ActionResult = { error?: string };

/** Holds seats for the party, then opens the booking to pay. */
export async function holdSeats(input: HoldSeatsInput): Promise<ActionResult> {
  await requireUser(`/book/${input.expeditionId}`);
  const parsed = holdSeatsInputSchema.safeParse(input);
  if (!parsed.success) return { error: "Some hiker details need fixing." };

  const supabase = await createClient();
  const { data: booking, error } = await supabase.rpc("hold_seats", {
    p_expedition_id: parsed.data.expeditionId,
    p_consent: parsed.data.consent,
    p_participants: parsed.data.participants.map((p) => ({
      full_name: p.fullName,
      birthdate: p.birthdate,
      phone: p.phone ?? null,
      emergency_contact_name: p.emergencyContactName,
      emergency_contact_phone: p.emergencyContactPhone,
      is_booker: p.isBooker,
    })),
  });
  if (error || !booking) return { error: errorMessage(error) };
  redirect(`/bookings/${booking.id}`);
}

/**
 * Pays through the payment provider (ADR 0004). Live, that's PayMongo's checkout, which
 * comes back to the booking once paid; its webhook confirms the booking. In test mode,
 * mock_pay() confirms it at once.
 */
export async function payBooking(bookingId: string): Promise<ActionResult> {
  await requireUser(`/bookings/${bookingId}`);
  const supabase = await createClient();
  const { data: config } = await supabase.from("app_config").select("payments_mode").single();
  if (config?.payments_mode === "live") {
    const { data, error } = await supabase.functions.invoke<{ url: string }>("create-checkout", {
      body: { booking_id: bookingId, web: true },
    });
    if (error || !data) {
      // The function answers { error: <hint> }, which errorMessage() explains.
      const body =
        error instanceof FunctionsHttpError
          ? ((await (error.context as Response).json().catch(() => null)) as { error?: string } | null)
          : null;
      return { error: errorMessage({ hint: body?.error ?? "checkout_failed" }) };
    }
    redirect(data.url);
  }

  const { error } = await supabase.rpc("mock_pay", { p_booking_id: bookingId });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

export async function cancelBooking(bookingId: string): Promise<ActionResult> {
  await requireUser(`/bookings/${bookingId}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_booking", { p_booking_id: bookingId });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

/** Records a certificate the browser already uploaded to the participant's folder. */
export async function submitMedicalCertificate(
  bookingId: string,
  participantId: string,
  path: string,
): Promise<ActionResult> {
  await requireUser(`/bookings/${bookingId}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_medical_clearance", {
    p_participant_id: participantId,
    p_file_path: path,
  });
  if (error) return { error: errorMessage(error, "The certificate didn't save. Try again.") };
  refresh();
  return {};
}

/** Rates a completed trip, or edits the rating. One review per booking. */
export async function submitReview(
  bookingId: string,
  rating: number,
  body: string,
): Promise<ActionResult> {
  await requireUser(`/bookings/${bookingId}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_review", {
    p_booking_id: bookingId,
    p_rating: rating,
    p_body: body,
  });
  if (error) return { error: errorMessage(error) };
  // Discover shows each trail's rating.
  updateTag(CATALOG_TAG);
  refresh();
  return {};
}
