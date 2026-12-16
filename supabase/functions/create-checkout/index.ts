// Opens a PayMongo checkout for a held booking (ADR 0004). The app and the website call
// this as the signed-in hiker; payable_booking() checks the booking is theirs, still held,
// and that payments are live. Only PayMongo's webhook confirms the booking
// (paymongo-webhook), never this.
//
// Secrets: PAYMONGO_SECRET_KEY. PUBLIC_SITE_URL for the website's return links (the same
// one the notification emails use). Never log the hiker's details: codes only.

import { createClient } from "@supabase/supabase-js";
import { paymongo } from "../_shared/paymongo.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const secretKey = Deno.env.get("PAYMONGO_SECRET_KEY");
const siteUrl = (Deno.env.get("PUBLIC_SITE_URL") ?? "http://localhost:3000").replace(/\/$/, "");
// What the app promises hikers. Each one must be turned on in the PayMongo account.
const METHODS = ["gcash", "paymaya", "card"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// payable_booking()'s refusals, passed on for the apps to explain.
const REFUSALS = new Set(["payments_unavailable", "booking_not_found", "not_payable"]);

// The Expo web build calls this from the browser.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Payable = { booking_reference: string; amount_php: number; party_size: number; trail: string; trip: string };
type Session = { id: string; attributes: { checkout_url: string } };

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

function failure(step: string, detail: string | number | undefined) {
  console.error(JSON.stringify({ step, detail: detail ?? "unknown" }));
  return reply({ error: "checkout_failed" }, 502);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: cors });
  if (!secretKey) return reply({ error: "payments_unavailable" }, 503);

  // The gateway doesn't check the JWT (verify_jwt = false in config.toml). PostgREST does
  // when payable_booking() runs as the caller: anon can't run it.
  const authorization = req.headers.get("Authorization");
  const apikey = req.headers.get("apikey");
  if (!authorization || !apikey) return reply({ error: "not_signed_in" }, 401);

  let bookingId: unknown;
  let web: unknown;
  try {
    ({ booking_id: bookingId, web } = await req.json());
  } catch {
    return reply({ error: "invalid_request" }, 400);
  }
  if (typeof bookingId !== "string" || !UUID.test(bookingId)) return reply({ error: "invalid_request" }, 400);

  const supabase = createClient(url, apikey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data, error } = await supabase.rpc("payable_booking", { p_booking_id: bookingId }).single();
  if (error) {
    if (error.hint && REFUSALS.has(error.hint)) return reply({ error: error.hint }, 409);
    return error.code === "42501" || error.code === "PGRST301"
      ? reply({ error: "not_signed_in" }, 401)
      : failure("payable", error.code);
  }
  const booking = data as Payable;

  // The website comes back to the booking, which waits for the webhook. The app leaves
  // these out: PayMongo shows its own receipt, and the app hears the webhook live.
  // shortcut: sessions stay open after the hold runs out (a late payment retakes free seats
  // or is refunded); store and expire them if late payments become common.
  const back = `${siteUrl}/bookings/${bookingId}`;
  let result;
  try {
    result = await paymongo<Session>(secretKey, "/checkout_sessions", {
      line_items: [
        {
          name: `${booking.trail} · ${booking.party_size} ${booking.party_size === 1 ? "hiker" : "hikers"}`,
          description: booking.trip,
          amount: Math.round(Number(booking.amount_php) * 100),
          currency: "PHP",
          quantity: 1,
        },
      ],
      payment_method_types: METHODS,
      description: `AkyatPH booking ${booking.booking_reference}`,
      reference_number: booking.booking_reference,
      metadata: { booking_id: bookingId },
      show_line_items: true,
      ...(web === true ? { success_url: `${back}?paid=1`, cancel_url: back } : {}),
    });
  } catch {
    return failure("paymongo", "network");
  }
  if (!result.ok) return failure("paymongo", result.code);

  return reply({ url: result.data.attributes.checkout_url });
});
