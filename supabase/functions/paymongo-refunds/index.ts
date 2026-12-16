// Sends the refunds PayMongo payments are owed: a cancelled booking's, or a payment that
// landed when its booking couldn't take it (ADR 0004). pg_cron calls this with the project
// secret key each minute while one waits (migration 20261216000300_paymongo.sql), and
// PayMongo's refund webhook settles each one (paymongo-webhook).
//
// Secrets: PAYMONGO_SECRET_KEY. Logs counts and PayMongo's error codes only.

import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";
import { paymongo } from "../_shared/paymongo.ts";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const secretKey = Deno.env.get("PAYMONGO_SECRET_KEY");

type Due = { id: string; payment_ref: string; amount_php: number };
type Refund = { id: string; attributes: { status: string } };

// pg_cron sends the project's secret key, which isn't a JWT, so the gateway doesn't
// verify it (verify_jwt = false in config.toml). Only that key may send.
function isServiceRole(req: Request): boolean {
  const given = new TextEncoder().encode(req.headers.get("Authorization") ?? "");
  const expected = new TextEncoder().encode(`Bearer ${serviceKey}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (!isServiceRole(req)) return new Response(null, { status: 401 });
  if (!secretKey) return Response.json({ error: "not_configured" }, { status: 503 });

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await supabase.rpc("claim_paymongo_refunds");
  if (error) {
    console.error(JSON.stringify({ step: "claim", code: error.code }));
    return Response.json({ error: "claim_failed" }, { status: 500 });
  }

  const counts = { sent: 0, refused: 0, retry: 0 };
  for (const due of (data ?? []) as Due[]) {
    let result;
    try {
      result = await paymongo<Refund>(secretKey, "/refunds", {
        amount: Math.round(Number(due.amount_php) * 100),
        payment_id: due.payment_ref,
        // A fixed reason and note: never the hiker's own words.
        reason: "others",
        notes: "AkyatPH booking cancelled, or paid after it could no longer take the payment.",
      });
    } catch {
      counts.retry++;
      continue;
    }

    let record;
    if (result.ok) {
      record = { p_payment_ref: due.payment_ref, p_status: result.data.attributes.status, p_refund_ref: result.data.id };
      counts.sent++;
    } else if ([400, 404, 422].includes(result.status)) {
      // Refused for good (past the refund window, a method that can't refund, already
      // refunded): admins hear about it and refund it by hand.
      console.error(JSON.stringify({ step: "refund", status: result.status, code: result.code }));
      record = { p_payment_ref: due.payment_ref, p_status: "failed", p_error: result.code };
      counts.refused++;
    } else {
      // A bad key, rate limits, or PayMongo trouble: claim_paymongo_refunds() offers it again.
      console.error(JSON.stringify({ step: "refund", status: result.status, code: result.code }));
      counts.retry++;
      continue;
    }
    const { error: recordError } = await supabase.rpc("record_paymongo_refund", record);
    if (recordError) console.error(JSON.stringify({ step: "record", code: recordError.code }));
  }

  console.log(JSON.stringify(counts));
  return Response.json(counts);
});
