import type { NextRequest } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { documentFor } from "@/lib/operator-documents";
import { createClient } from "@/lib/supabase/server";

// Opens one of the owner's own registration documents through a link that works for a
// minute. Storage RLS limits reading to the operator's owners and admins.
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/operator/documents/[kind]">,
) {
  const { kind } = await params;
  const ctx = await getOperatorContext();
  const doc = documentFor(kind);
  const path = ctx && doc ? ctx.operator[doc.column] : null;
  if (!path || ctx?.role !== "owner") return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data } = await supabase.storage.from("operator-documents").createSignedUrl(path, 60);
  if (!data?.signedUrl) return new Response("This file is no longer available.", { status: 410 });
  return new Response(null, {
    status: 302,
    headers: {
      Location: data.signedUrl,
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
