"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Enums } from "@akyatph/db";
import { requireUser } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { requireOperator } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "../actions";

// The team functions in the database check who's asking and keep the last owner; the
// checks here only fail fast with a friendlier message.

type Role = Enums<"operator_member_role">;

export type InviteState = FormState & { token?: string; email?: string };

export async function inviteMember(_prev: InviteState, formData: FormData): Promise<InviteState> {
  const { operator, role } = await requireOperator("/operator/team");
  if (role !== "owner") return { error: "Only the owner can invite people." };

  const email = z.email().safeParse(String(formData.get("email") ?? "").trim());
  if (!email.success) return { fieldErrors: { email: ["Enter their email address."] } };
  const inviteAs: Role = formData.get("role") === "owner" ? "owner" : "staff";

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_operator_invite", {
    p_operator_id: operator.id,
    p_email: email.data,
    p_role: inviteAs,
  });
  if (error) {
    if (error.hint === "already_member") return { error: "They're already on your team." };
    return { error: errorMessage(error) };
  }
  refresh();
  return { token: data.token, email: data.email };
}

export async function revokeInvite(inviteId: string): Promise<FormState> {
  await requireOperator("/operator/team");
  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_operator_invite", { p_invite_id: inviteId });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

export async function changeRole(userId: string, newRole: Role): Promise<FormState> {
  const { operator } = await requireOperator("/operator/team");
  if (newRole !== "owner" && newRole !== "staff")
    return { error: errorMessage({ hint: "invalid_status" }) };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_operator_member_role", {
    p_operator_id: operator.id,
    p_user_id: userId,
    p_role: newRole,
  });
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

/** Owners remove a teammate; anyone can remove themselves to leave. */
export async function removeMember(userId: string): Promise<FormState> {
  const { operator, user } = await requireOperator("/operator/team");
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_operator_member", {
    p_operator_id: operator.id,
    p_user_id: userId,
  });
  if (error) return { error: errorMessage(error) };
  if (userId === user.id) redirect("/");
  refresh();
  return {};
}

export async function acceptInvite(token: string): Promise<FormState> {
  await requireUser(`/operator/invite/${token}`);
  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_operator_invite", { p_token: token });
  if (error) return { error: errorMessage(error) };
  redirect("/operator");
}

/** Signed in with the wrong account: sign out and come back to the invite. */
export async function switchAccount(token: string) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/login?next=${encodeURIComponent(`/operator/invite/${token}`)}`);
}
