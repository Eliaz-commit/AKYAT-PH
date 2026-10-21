import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import type { Enums } from "@akyatph/db";
import { getCurrentUser, requireUser, type CurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Operator = {
  id: string;
  name: string;
  slug: string;
  verification_status: Enums<"operator_verification">;
  contact_email: string | null;
  contact_phone: string | null;
  dot_accreditation_no: string | null;
  mayors_permit_no: string | null;
  business_registration_no: string | null;
  dot_accreditation_file: string | null;
  mayors_permit_file: string | null;
  business_registration_file: string | null;
};

export type OperatorContext = {
  user: CurrentUser;
  role: Enums<"operator_member_role">;
  operator: Operator;
};

const OPERATOR_COLUMNS =
  "id, name, slug, verification_status, contact_email, contact_phone, dot_accreditation_no, mayors_permit_no, business_registration_no, dot_accreditation_file, mayors_permit_file, business_registration_file";

/**
 * The operator the signed-in user works for, or null if they're signed out or haven't
 * joined one. v1 has one operator per user (multi-branch operators are deferred), so it
 * takes the oldest membership. Reads cookies, so call it inside a Suspense boundary.
 * Cached per request.
 */
export const getOperatorContext = cache(async (): Promise<OperatorContext | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("operator_members")
    .select(`role, operators (${OPERATOR_COLUMNS})`)
    .eq("user_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!data?.operators) return null;
  return { user, role: data.role, operator: data.operators as Operator };
});

/** Like getOperatorContext, but sends users without an operator to sign one up. */
export async function requireOperator(returnTo: string): Promise<OperatorContext> {
  await requireUser(returnTo);
  const ctx = await getOperatorContext();
  if (!ctx) redirect("/operator/join");
  return ctx;
}
