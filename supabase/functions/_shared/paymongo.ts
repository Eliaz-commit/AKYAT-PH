// PayMongo helpers for the payment Edge Functions (ADR 0004). Web APIs only, so Node runs
// paymongo.test.ts against the same file Deno deploys.

const API = "https://api.paymongo.com/v1";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// record_paymongo_refund() takes these; anything newer is ignored rather than retried.
const REFUND_STATUSES = new Set(["pending", "processing", "succeeded", "failed"]);

export type PayMongoResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string };

/** POSTs to PayMongo's API with the secret key. Throws only when PayMongo can't be reached. */
export async function paymongo<T>(
  secretKey: string,
  path: string,
  attributes: Record<string, unknown>,
): Promise<PayMongoResult<T>> {
  const res = await fetch(`${API}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      Authorization: `Basic ${btoa(`${secretKey}:`)}`,
    },
    body: JSON.stringify({ data: { attributes } }),
  });
  const body = (await res.json().catch(() => null)) as { data?: T; errors?: { code?: string }[] } | null;
  if (res.ok && body?.data) return { ok: true, data: body.data };
  return { ok: false, status: res.status, code: body?.errors?.[0]?.code ?? `http_${res.status}` };
}

/**
 * Checks a webhook's Paymongo-Signature header ("t=<time>,te=<test>,li=<live>"): an
 * HMAC-SHA256 of "<time>.<raw body>" keyed with the webhook's secret. A test-mode event
 * fills te and a live one li.
 */
export async function verifySignature(header: string | null, rawBody: string, secret: string): Promise<boolean> {
  const parts = new Map(
    (header ?? "").split(",").map((part) => {
      const i = part.indexOf("=");
      return [part.slice(0, i).trim(), part.slice(i + 1).trim()] as const;
    }),
  );
  const time = parts.get("t");
  const signature = parts.get("li") || parts.get("te");
  if (!time || !signature || !/^[0-9a-f]{64}$/i.test(signature)) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = Uint8Array.from(signature.match(/../g)!, (pair) => parseInt(pair, 16));
  // verify() compares in constant time.
  return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(`${time}.${rawBody}`));
}

type Resource = { id?: unknown; type?: unknown; attributes?: Record<string, unknown> };

export type PayMongoEvent =
  | { kind: "paid"; bookingId: string; paymentRef: string; amountPhp: number }
  | { kind: "refund"; paymentRef: string; refundRef: string | null; status: string };

/** What a webhook body asks of us, or null when there's nothing to do. */
export function readEvent(body: unknown): PayMongoEvent | null {
  const outer = (body as { data?: Resource } | null)?.data;
  // Events wrap their resource in data.attributes.data. A bare refund reads the same.
  const isEvent = outer?.type === "event";
  const type = isEvent ? outer?.attributes?.type : undefined;
  const resource = (isEvent ? outer?.attributes?.data : outer) as Resource | undefined;
  const attrs = resource?.attributes ?? {};

  if (type === "checkout_session.payment.paid") {
    // Only checkouts that create-checkout opened carry a booking.
    const bookingId = (attrs.metadata as { booking_id?: unknown } | undefined)?.booking_id;
    const payment = (attrs.payments as Resource[] | undefined)?.find((p) => p.attributes?.status === "paid");
    const amount = payment?.attributes?.amount;
    if (typeof bookingId !== "string" || !UUID.test(bookingId)) return null;
    if (typeof payment?.id !== "string" || typeof amount !== "number") return null;
    return { kind: "paid", bookingId, paymentRef: payment.id, amountPhp: amount / 100 };
  }

  if (resource?.type === "refund") {
    const { payment_id: paymentRef, status } = attrs;
    if (typeof paymentRef !== "string" || typeof status !== "string" || !REFUND_STATUSES.has(status)) {
      return null;
    }
    return { kind: "refund", paymentRef, refundRef: typeof resource.id === "string" ? resource.id : null, status };
  }

  if (type === "payment.refunded" && resource?.type === "payment" && attrs.status === "refunded") {
    if (typeof resource.id !== "string") return null;
    return { kind: "refund", paymentRef: resource.id, refundRef: null, status: "succeeded" };
  }

  return null;
}
