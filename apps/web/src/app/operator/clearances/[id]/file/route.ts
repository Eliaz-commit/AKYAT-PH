import type { NextRequest } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";

// Opens a hiker's medical certificate. The link the operator clicks carries only the
// clearance id; this looks up the private path (RLS: the trip's operator staff only),
// signs it for a minute, and redirects. Nothing here is logged or cached.

const SIGNED_URL_SECONDS = 60;

export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/operator/clearances/[id]/file">,
) {
  const { id } = await params;
  if (!(await getOperatorContext())) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: clearance } = await supabase
    .from("clearances")
    .select("file_path")
    .eq("id", id)
    .eq("kind", "medical")
    .maybeSingle();
  if (!clearance?.file_path) return new Response("Not found", { status: 404 });

  const { data } = await supabase.storage
    .from("medical-files")
    .createSignedUrl(clearance.file_path, SIGNED_URL_SECONDS);
  if (!data?.signedUrl) {
    // The file is gone, most likely deleted by the retention job after the trip.
    return new Response("This file is no longer available.", { status: 410 });
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: data.signedUrl,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
