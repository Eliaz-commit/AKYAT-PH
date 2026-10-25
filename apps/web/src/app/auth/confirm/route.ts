import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNextPath } from "@/lib/auth";

// Target of the links in sign-up and email-change emails. Custom templates link here with a
// token_hash; Supabase's default templates go through Supabase first and arrive with a
// one-time code instead. Both work.
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  } else if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, request.url));
  } else if (searchParams.get("message")) {
    // An email change sends a link to both the old and the new address. After the first
    // one, Supabase comes back with only a message; the change waits for the second.
    const account = new URL("/account", request.url);
    account.searchParams.set("email", "confirm-other");
    return NextResponse.redirect(account);
  }

  const failed = new URL("/login", request.url);
  failed.searchParams.set("error", "link-expired");
  return NextResponse.redirect(failed);
}
