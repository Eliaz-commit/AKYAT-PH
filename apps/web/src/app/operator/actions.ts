"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { TablesUpdate } from "@akyatph/db";
import {
  CLEARANCE_STATUSES,
  PERMIT_STAGES,
  expeditionInputSchema,
  operatorInputSchema,
  type ClearanceStatus,
  type PermitStage,
} from "@akyatph/schemas";
import { requireUser } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { getOperatorContext, requireOperator } from "@/lib/operator";
import { documentFor } from "@/lib/operator-documents";
import { createClient } from "@/lib/supabase/server";

export type FormState = {
  error?: string;
  message?: string;
  fieldErrors?: Record<string, string[] | undefined>;
};

// Writes go through RLS and the security-definer functions, which make the real access
// decisions. The checks here only fail fast with a friendlier message.

// ── Operator details ────────────────────────────────────────────────────────

function operatorFields(formData: FormData) {
  return operatorInputSchema.safeParse({
    name: formData.get("name"),
    contactEmail: formData.get("contactEmail"),
    contactPhone: formData.get("contactPhone"),
    dotAccreditationNo: formData.get("dotAccreditationNo"),
    mayorsPermitNo: formData.get("mayorsPermitNo"),
    businessRegistrationNo: formData.get("businessRegistrationNo"),
  });
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "operator"
  );
}

export async function registerOperator(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireUser("/operator/join");
  if (await getOperatorContext()) redirect("/operator");

  const parsed = operatorFields(formData);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const v = parsed.data;

  const supabase = await createClient();
  const base = slugify(v.name);
  // A trigger makes the creator the owner. No .select() here: the membership row doesn't
  // exist yet when RETURNING is checked against the read policy.
  for (const slug of [base, `${base}-${Math.random().toString(36).slice(2, 6)}`]) {
    const { error } = await supabase.from("operators").insert({
      name: v.name,
      slug,
      contact_email: v.contactEmail,
      contact_phone: v.contactPhone,
      dot_accreditation_no: v.dotAccreditationNo,
      mayors_permit_no: v.mayorsPermitNo,
      business_registration_no: v.businessRegistrationNo,
    });
    if (!error) redirect("/operator");
    if (error.code !== "23505") return { error: errorMessage(error) };
  }
  return { error: "That business name is taken. Add your town or a word to it." };
}

export async function updateOperator(_prev: FormState, formData: FormData): Promise<FormState> {
  const { operator, role } = await requireOperator("/operator/settings");
  if (role !== "owner") return { error: "Only the owner can change these details." };

  const parsed = operatorFields(formData);
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };
  const v = parsed.data;

  const supabase = await createClient();
  const { error } = await supabase
    .from("operators")
    .update({
      name: v.name,
      contact_email: v.contactEmail,
      contact_phone: v.contactPhone,
      dot_accreditation_no: v.dotAccreditationNo,
      mayors_permit_no: v.mayorsPermitNo,
      business_registration_no: v.businessRegistrationNo,
    })
    .eq("id", operator.id);
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: "Saved." };
}

// ── Expeditions ─────────────────────────────────────────────────────────────

// Owners set up trips: dates, seats, and prices. Staff run them.
const OWNER_SETS_UP_TRIPS = "Only the owner can set up or change trips.";

function parseJsonField(formData: FormData, name: string): unknown {
  try {
    return JSON.parse(String(formData.get(name) ?? "[]"));
  } catch {
    return [];
  }
}

/** Creates or updates an expedition. `intent` is the button the operator pressed. */
export async function saveExpedition(
  expeditionId: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { operator, role } = await requireOperator("/operator/expeditions/new");
  if (role !== "owner") return { error: OWNER_SETS_UP_TRIPS };
  const publish = formData.get("intent") === "publish";
  if (publish && operator.verification_status !== "verified") {
    return { error: "Publishing unlocks once AkyatPH verifies your operator account." };
  }

  const parsed = expeditionInputSchema.safeParse({
    trailId: formData.get("trailId"),
    title: formData.get("title"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    capacity: formData.get("capacity"),
    minParticipants: formData.get("minParticipants"),
    pricePhp: formData.get("pricePhp"),
    meetingPoint: formData.get("meetingPoint") ?? undefined,
    meetingAt: formData.get("meetingAt") ?? undefined,
    returnBy: formData.get("returnBy") ?? undefined,
    inclusions: parseJsonField(formData, "inclusions"),
    itinerary: parseJsonField(formData, "itinerary"),
  });
  if (!parsed.success) {
    return {
      error: "Some details need fixing.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }
  const v = parsed.data;

  const row = {
    title: v.title,
    start_date: v.startDate,
    end_date: v.endDate,
    capacity: v.capacity,
    min_participants: v.minParticipants,
    price_php: v.pricePhp,
    meeting_point: v.meetingPoint ?? null,
    // The form's datetime-local value is Manila wall-clock time.
    meeting_at: v.meetingAt ? `${v.meetingAt}:00+08:00` : null,
    return_by: v.returnBy ? `${v.returnBy}:00+08:00` : null,
    inclusions: v.inclusions,
    itinerary: v.itinerary,
    status: publish ? ("published" as const) : ("draft" as const),
  };

  const supabase = await createClient();
  if (expeditionId) {
    const { error } = await supabase.from("expeditions").update(row).eq("id", expeditionId);
    if (error) return { error: errorMessage(error) };
    redirect(`/operator/expeditions/${expeditionId}`);
  }

  const { data, error } = await supabase
    .from("expeditions")
    .insert({ ...row, trail_id: v.trailId, operator_id: operator.id })
    .select("id")
    .single();
  if (error) return { error: errorMessage(error) };
  redirect(`/operator/expeditions/${data.id}`);
}

export async function publishExpedition(expeditionId: string): Promise<FormState> {
  const { operator, role } = await requireOperator(`/operator/expeditions/${expeditionId}`);
  if (role !== "owner") return { error: OWNER_SETS_UP_TRIPS };
  if (operator.verification_status !== "verified") {
    return { error: "Publishing unlocks once AkyatPH verifies your operator account." };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("expeditions")
    .update({ status: "published" })
    .eq("id", expeditionId);
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: "Published. Hikers can book it now." };
}

export async function cancelExpedition(
  expeditionId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { role } = await requireOperator(`/operator/expeditions/${expeditionId}`);
  if (role !== "owner") return { error: "Only the owner can cancel a trip." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_expedition", {
    p_expedition_id: expeditionId,
    p_reason: String(formData.get("reason") ?? ""),
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: "Cancelled. Every booking was cancelled and paid seats refunded." };
}

export async function deleteDraft(expeditionId: string): Promise<FormState> {
  const { role } = await requireOperator(`/operator/expeditions/${expeditionId}`);
  if (role !== "owner") return { error: OWNER_SETS_UP_TRIPS };
  const supabase = await createClient();
  const { error, count } = await supabase
    .from("expeditions")
    .delete({ count: "exact" })
    .eq("id", expeditionId);
  if (error) return { error: errorMessage(error) };
  if (!count) return { error: "Only empty drafts can be deleted." };
  redirect("/operator/expeditions");
}

// ── Permits, clearances, check-in ───────────────────────────────────────────

export async function advancePermit(
  expeditionId: string,
  toStage: PermitStage,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireOperator(`/operator/expeditions/${expeditionId}`);
  if (!PERMIT_STAGES.includes(toStage)) return { error: errorMessage({ hint: "invalid_status" }) };

  const text = (name: string) => String(formData.get(name) ?? "").trim() || undefined;
  const supabase = await createClient();
  const { error } = await supabase.rpc("advance_permit", {
    p_expedition_id: expeditionId,
    p_to_stage: toStage,
    p_ref: text("ref"),
    p_guide_id: text("guideId"),
    p_note: text("note"),
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

export async function reviewClearance(
  clearanceId: string,
  status: ClearanceStatus,
): Promise<FormState> {
  await requireOperator("/operator");
  if (!CLEARANCE_STATUSES.includes(status))
    return { error: errorMessage({ hint: "invalid_status" }) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("review_clearance", {
    p_clearance_id: clearanceId,
    p_status: status,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

export async function checkInBooking(bookingId: string): Promise<FormState> {
  await requireOperator("/operator");
  const supabase = await createClient();
  const { error } = await supabase.rpc("check_in_booking", { p_booking_id: bookingId });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

// ── Guides ──────────────────────────────────────────────────────────────────

const guideInputSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the guide's full name").max(120),
  accreditationNo: z.string().trim().max(60).optional(),
  association: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
});

export async function addGuide(_prev: FormState, formData: FormData): Promise<FormState> {
  const { operator } = await requireOperator("/operator/guides");
  const parsed = guideInputSchema.safeParse({
    fullName: formData.get("fullName"),
    accreditationNo: formData.get("accreditationNo") || undefined,
    association: formData.get("association") || undefined,
    phone: formData.get("phone") || undefined,
  });
  if (!parsed.success) return { fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const supabase = await createClient();
  const { error } = await supabase.from("guides").insert({
    operator_id: operator.id,
    full_name: parsed.data.fullName,
    accreditation_no: parsed.data.accreditationNo ?? null,
    association: parsed.data.association ?? null,
    phone: parsed.data.phone ?? null,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: `${parsed.data.fullName} added.` };
}

export async function removeGuide(guideId: string): Promise<FormState> {
  await requireOperator("/operator/guides");
  const supabase = await createClient();
  const { error } = await supabase.from("guides").delete().eq("id", guideId);
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

/** A one-time code the guide types into the app to link their account (7 days). */
export async function createGuideCode(guideId: string): Promise<FormState> {
  await requireOperator("/operator/guides");
  const supabase = await createClient();
  const { error } = await supabase.rpc("create_guide_code", { p_guide_id: guideId });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

/** Unlinks the guide's account, or drops their unused code. */
export async function revokeGuideAccess(guideId: string): Promise<FormState> {
  await requireOperator("/operator/guides");
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_guide_access", { p_guide_id: guideId });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

// ── Registration documents ──────────────────────────────────────────────────

/**
 * Attaches a document the browser already uploaded to <operator_id>/ in the private
 * operator-documents bucket, and deletes the file it replaces. A check constraint keeps
 * each path inside the operator's own folder.
 */
export async function attachOperatorDocument(kind: string, path: string): Promise<FormState> {
  const { operator, role } = await requireOperator("/operator/settings");
  if (role !== "owner") return { error: "Only the owner can upload documents." };
  const doc = documentFor(kind);
  if (!doc) return { error: errorMessage({ hint: "invalid_status" }) };

  const supabase = await createClient();
  const { error } = await supabase
    .from("operators")
    .update({ [doc.column]: path } as TablesUpdate<"operators">)
    .eq("id", operator.id);
  if (error) return { error: errorMessage(error, "That document couldn't be saved. Try again.") };
  const previous = operator[doc.column];
  if (previous && previous !== path) {
    await supabase.storage.from("operator-documents").remove([previous]);
  }
  refresh();
  return { message: `${doc.label} uploaded.` };
}

// ── Reviews ─────────────────────────────────────────────────────────────────

/** Anyone on the team replies to a review; an empty reply removes it. */
export async function replyToReview(reviewId: string, reply: string): Promise<FormState> {
  await requireOperator("/operator/reviews");
  const supabase = await createClient();
  const { error } = await supabase.rpc("reply_to_review", {
    p_review_id: reviewId,
    p_reply: reply,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: reply.trim() ? "Reply posted." : "Reply removed." };
}

// ── On the trail ────────────────────────────────────────────────────────────

/** mark_group_returned() checks the group out (or undoes it); staff and the trip's guide may. */
export async function markGroupReturned(
  expeditionId: string,
  returned: boolean,
): Promise<FormState> {
  await requireOperator(`/operator/expeditions/${expeditionId}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_group_returned", {
    p_expedition: expeditionId,
    p_returned: returned,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}
