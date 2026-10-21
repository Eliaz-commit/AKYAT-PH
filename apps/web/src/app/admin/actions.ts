"use server";

import { refresh } from "next/cache";
import type { Enums } from "@akyatph/db";
import { requireAdmin } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../operator/actions";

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
