"use server";

import { refresh } from "next/cache";
import { requireUser } from "@/lib/auth";
import { errorMessage } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export async function markAllRead(): Promise<{ error?: string }> {
  await requireUser("/notifications");
  const supabase = await createClient();
  const { error } = await supabase.rpc("mark_notifications_read", {});
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}

/** Email copies of notifications, on or off. In-app notifications always show. */
export async function setEmailNotifications(on: boolean): Promise<{ error?: string }> {
  const user = await requireUser("/account");
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ email_notifications: on })
    .eq("id", user.id);
  if (error) return { error: errorMessage(error) };
  refresh();
  return {};
}
