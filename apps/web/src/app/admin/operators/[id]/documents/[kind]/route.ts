import type { NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { documentFor } from "@/lib/operator-documents";
import { createClient } from "@/lib/supabase/server";

// Lets an admin open an operator's registration document to verify it, through a link
// that works for a minute.
export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/admin/operators/[id]/documents/[kind]">,
) {
  const { id, kind } = await params;
  const user = await getCurrentUser();
  const doc = documentFor(kind);
  if (!user?.isAdmin || !doc) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: operator } = await supabase
    .from("operators")
    .select(doc.column)
    .eq("id", id)
    .maybeSingle();
  const path = operator ? (operator as Record<string, string | null>)[doc.column] : null;
  if (!path) return new Response("Not found", { status: 404 });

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
