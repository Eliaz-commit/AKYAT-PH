import { NextResponse, type NextRequest } from "next/server";
import { safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

// Opening a notification marks it read and goes where it points. RLS only finds the
// signed-in user's own notifications; links are always paths inside the app.
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/notifications/[id]/open">,
) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("notifications").select("link").eq("id", id).maybeSingle();
  if (data) await supabase.rpc("mark_notifications_read", { p_ids: [id] });
  return NextResponse.redirect(new URL(safeNextPath(data?.link, "/notifications"), request.url));
}
