"use server";

import { refresh, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Enums } from "@akyatph/db";
import { trailInputSchema, waypointInputSchema, type WaypointInput } from "@akyatph/schemas";
import { requireAdmin } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../operator/actions";

// Admin writes. RLS and the database functions decide; requireAdmin() only fails fast.
// Catalog edits are written to the audit log by a trigger, and refunds by their function.

const DECISIONS: Enums<"operator_verification">[] = [
  "verified",
  "rejected",
  "suspended",
  "pending",
];

/** verify_operator() checks the caller is an admin and writes the decision to the audit log. */
export async function decideOperator(
  operatorId: string,
  status: Enums<"operator_verification">,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/operators");
  if (!DECISIONS.includes(status)) return { error: errorMessage({ hint: "invalid_status" }) };

  const note = String(formData.get("note") ?? "").trim();
  if ((status === "rejected" || status === "suspended") && !note) {
    return { error: "Write a reason. It goes in the audit log." };
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("verify_operator", {
    p_operator_id: operatorId,
    p_status: status,
    p_note: note || undefined,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

// ── Trails ──────────────────────────────────────────────────────────────────

/** Creates or updates a trail, then shows the change on Discover right away. */
export async function saveTrail(
  trailId: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/trails");
  const text = (name: string) => String(formData.get(name) ?? "");
  const parsed = trailInputSchema.safeParse({
    name: text("name"),
    slug: text("slug"),
    mountain: text("mountain"),
    region: text("region"),
    province: text("province"),
    municipality: text("municipality"),
    masl: text("masl"),
    difficulty: text("difficulty"),
    trailClass: text("trailClass"),
    typicalDays: text("typicalDays"),
    hoursToSummit: text("hoursToSummit"),
    summary: text("summary"),
    sourceUrl: text("sourceUrl"),
    status: text("status"),
    isPublished: formData.get("isPublished") === "on",
  });
  if (!parsed.success) {
    return {
      error: "Some details need fixing.",
      fieldErrors: z.flattenError(parsed.error).fieldErrors,
    };
  }
  const v = parsed.data;
  const row = {
    name: v.name,
    slug: v.slug,
    mountain: v.mountain,
    region: v.region,
    province: v.province,
    municipality: v.municipality ?? null,
    masl: v.masl,
    difficulty: v.difficulty,
    trail_class: v.trailClass ?? null,
    typical_days: v.typicalDays,
    hours_to_summit: v.hoursToSummit ?? null,
    summary: v.summary ?? null,
    source_url: v.sourceUrl ?? null,
    status: v.status,
    is_published: v.isPublished,
  };

  const supabase = await createClient();
  if (trailId) {
    const { error } = await supabase.from("trails").update(row).eq("id", trailId);
    if (error) return { error: trailError(error) };
    updateTag(CATALOG_TAG);
    refresh();
    return { message: "Saved." };
  }
  const { data, error } = await supabase.from("trails").insert(row).select("id").single();
  if (error) return { error: trailError(error) };
  updateTag(CATALOG_TAG);
  redirect(`/admin/trails/${data.id}`);
}

function trailError(error: { code?: string }) {
  return error.code === "23505" ? "Another trail already uses that slug." : errorMessage(error);
}

/** Points the trail at a photo the browser already uploaded, and deletes the one it replaces. */
export async function setTrailPhoto(trailId: string, path: string | null): Promise<FormState> {
  await requireAdmin(`/admin/trails/${trailId}`);
  const supabase = await createClient();
  const { data: trail } = await supabase
    .from("trails")
    .select("photo_path")
    .eq("id", trailId)
    .maybeSingle();
  if (!trail) return { error: "We couldn't find that trail." };

  const { error } = await supabase.from("trails").update({ photo_path: path }).eq("id", trailId);
  if (error) return { error: errorMessage(error, "That photo couldn't be saved. Try again.") };
  if (trail.photo_path && trail.photo_path !== path) {
    await supabase.storage.from("trail-photos").remove([trail.photo_path]);
  }
  updateTag(CATALOG_TAG);
  refresh();
  return {};
}

/** Replaces the trail's stops with the list as given, in order. */
export async function saveWaypoints(
  trailId: string,
  waypoints: WaypointInput[],
): Promise<FormState> {
  await requireAdmin(`/admin/trails/${trailId}`);
  const parsed = z.array(waypointInputSchema).max(40).safeParse(waypoints);
  if (!parsed.success)
    return { error: "Every stop needs a kind and a name of at least 2 characters." };

  const supabase = await createClient();
  const { error: removeError } = await supabase.from("waypoints").delete().eq("trail_id", trailId);
  if (removeError) return { error: errorMessage(removeError) };
  if (parsed.data.length) {
    const { error } = await supabase.from("waypoints").insert(
      parsed.data.map((w, i) => ({
        trail_id: trailId,
        kind: w.kind,
        name: w.name,
        elevation_m: w.elevationM,
        km_from_start: w.kmFromStart,
        sort_order: i,
      })),
    );
    if (error) return { error: errorMessage(error) };
  }
  refresh();
  return { message: "Stops saved." };
}

// ── Bookings ────────────────────────────────────────────────────────────────

/** admin_cancel_booking() refunds any payment and writes the reason to the audit log. */
export async function refundBooking(
  bookingId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin(`/admin/bookings/${bookingId}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_cancel_booking", {
    p_booking_id: bookingId,
    p_reason: String(formData.get("reason") ?? ""),
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: "Cancelled. Any payment was refunded and the seats went back on sale." };
}

// ── Reviews ─────────────────────────────────────────────────────────────────

/** moderate_review() hides a review from the public (with a reason) or shows it again, and logs it. */
export async function moderateReview(
  reviewId: string,
  hide: boolean,
  reason: string,
): Promise<FormState> {
  await requireAdmin("/admin/reviews");
  const supabase = await createClient();
  const { error } = await supabase.rpc("moderate_review", {
    p_review_id: reviewId,
    p_hide: hide,
    p_reason: reason || undefined,
  });
  if (error) return { error: errorMessage(error) };
  updateTag(CATALOG_TAG);
  refresh();
  return {};
}

// ── Payouts ─────────────────────────────────────────────────────────────────

/** mark_payout_paid() records the transfer, logs it, and tells the operator's owners. */
export async function markPayoutPaid(
  payoutId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/payouts");
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_payout_paid", {
    p_payout_id: payoutId,
    p_reference: String(formData.get("reference") ?? ""),
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: "Marked sent. The owners were told." };
}

/** set_operator_commission() takes a fraction and logs the change; the form speaks percent. */
export async function setCommission(
  operatorId: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireAdmin("/admin/payouts");
  const raw = String(formData.get("percent") ?? "").trim();
  const percent = Number(raw);
  if (raw === "" || !Number.isFinite(percent) || percent < 0 || percent > 50) {
    return { error: errorMessage({ hint: "invalid_commission" }) };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_operator_commission", {
    p_operator_id: operatorId,
    p_rate: Math.round(percent * 100) / 10_000,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return { message: "Saved. It applies to trips that end from now on." };
}

// ── Community ───────────────────────────────────────────────────────────────

/** moderate_post() hides a post with a reason, or shows it again; both are logged. */
export async function moderatePost(
  postId: string,
  hide: boolean,
  reason: string,
): Promise<FormState> {
  await requireAdmin("/admin/posts");
  const supabase = await createClient();
  const { error } = await supabase.rpc("moderate_post", {
    p_post: postId,
    p_hide: hide,
    p_reason: reason || undefined,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

/** moderate_group() sets a club's verified badge and hides or shows it; logged. */
export async function moderateGroup(
  groupId: string,
  verified: boolean,
  hide: boolean,
  reason: string,
): Promise<FormState> {
  await requireAdmin("/admin/posts");
  const supabase = await createClient();
  const { error } = await supabase.rpc("moderate_group", {
    p_group: groupId,
    p_verified: verified,
    p_hide: hide,
    p_reason: reason || undefined,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}
