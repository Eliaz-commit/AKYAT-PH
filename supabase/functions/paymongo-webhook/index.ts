// PayMongo calls this when a checkout is paid or a refund moves (ADR 0004). It checks
// PayMongo's signature, then records what happened: record_paymongo_payment() confirms the
// booking, or keeps the money for a refund; record_paymongo_refund() settles refunds.
//
// Secrets: PAYMONGO_WEBHOOK_SECRET, the secret_key PayMongo returns when the webhook is
// registered (README). Never log payloads, which hold the payer's billing details.

import { createClient } from "@supabase/supabase-js";
import { readEvent, verifySignature, type PayMongoEvent } from "../_shared/paymongo.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const webhookSecret = Deno.env.get("PAYMONGO_WEBHOOK_SECRET");

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (!webhookSecret) return Response.json({ error: "not_configured" }, { status: 503 });

  // PayMongo isn't a Supabase user, so the gateway can't check it (verify_jwt = false in
  // config.toml). The signature over the raw body is the check.
  const raw = await req.text();
  if (!(await verifySignature(req.headers.get("Paymongo-Signature"), raw, webhookSecret))) {
    return Response.json({ error: "invalid_signature" }, { status: 401 });
  }

  let event: PayMongoEvent | null;
  try {
    event = readEvent(JSON.parse(raw));
  } catch {
    event = null;
  }
  // Other events, and checkouts that aren't AkyatPH bookings: nothing to do.
  if (!event) return Response.json({ ok: true });

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } =
    event.kind === "paid"
      ? await supabase.rpc("record_paymongo_payment", {
          p_booking_id: event.bookingId,
          p_payment_ref: event.paymentRef,
          p_amount_php: event.amountPhp,
        })
      : await supabase.rpc("record_paymongo_refund", {
          p_payment_ref: event.paymentRef,
          p_status: event.status,
          p_refund_ref: event.refundRef,
        });
  if (error) {
    // PayMongo tries again until it gets a 2xx.
    console.error(JSON.stringify({ event: event.kind, code: error.code }));
    return Response.json({ error: "not_recorded" }, { status: 500 });
  }

  console.log(JSON.stringify({ event: event.kind, result: data ?? "recorded" }));
  return Response.json({ ok: true });
});
