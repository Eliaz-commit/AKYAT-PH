import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { readEvent, verifySignature } from "./paymongo.ts";

const SECRET = "whsk_test_secret";
const BOOKING = "a2300000-0000-4000-a000-000000000001";

const sign = (time: string, body: string, secret = SECRET) =>
  createHmac("sha256", secret).update(`${time}.${body}`).digest("hex");

const event = (type: string, data: unknown) => ({
  data: { id: "evt_1", type: "event", attributes: { type, livemode: false, data } },
});

const paid = JSON.stringify(
  event("checkout_session.payment.paid", {
    id: "cs_1",
    type: "checkout_session",
    attributes: {
      metadata: { booking_id: BOOKING },
      payments: [{ id: "pay_1", type: "payment", attributes: { amount: 250050, status: "paid" } }],
    },
  }),
);

test("accepts PayMongo's signature from test or live mode", async () => {
  assert.equal(await verifySignature(`t=1700000000,te=${sign("1700000000", paid)},li=`, paid, SECRET), true);
  assert.equal(await verifySignature(`t=1700000000,te=,li=${sign("1700000000", paid)}`, paid, SECRET), true);
});

test("refuses a changed body, time, or secret, and a missing signature", async () => {
  const good = sign("1700000000", paid);
  assert.equal(await verifySignature(`t=1700000000,te=${good},li=`, `${paid} `, SECRET), false);
  assert.equal(await verifySignature(`t=1700000001,te=${good},li=`, paid, SECRET), false);
  assert.equal(await verifySignature(`t=1700000000,te=${sign("1700000000", paid, "other")},li=`, paid, SECRET), false);
  assert.equal(await verifySignature(null, paid, SECRET), false);
  assert.equal(await verifySignature("t=1700000000,te=nothex,li=", paid, SECRET), false);
});

test("reads a paid checkout as the booking, payment, and amount in pesos", () => {
  assert.deepEqual(readEvent(JSON.parse(paid)), {
    kind: "paid",
    bookingId: BOOKING,
    paymentRef: "pay_1",
    amountPhp: 2500.5,
  });
});

test("reads refund updates, wrapped in an event or bare, and refunded payments", () => {
  const refund = { id: "ref_1", type: "refund", attributes: { payment_id: "pay_1", status: "succeeded" } };
  const expected = { kind: "refund", paymentRef: "pay_1", refundRef: "ref_1", status: "succeeded" };
  assert.deepEqual(readEvent(event("payment.refund.updated", refund)), expected);
  assert.deepEqual(readEvent({ data: refund }), expected);
  assert.deepEqual(
    readEvent(event("payment.refunded", { id: "pay_1", type: "payment", attributes: { status: "refunded" } })),
    { kind: "refund", paymentRef: "pay_1", refundRef: null, status: "succeeded" },
  );
});

test("ignores other events, other checkouts, and unknown refund statuses", () => {
  assert.equal(readEvent(event("payment.paid", { id: "pay_1", type: "payment", attributes: {} })), null);
  assert.equal(
    readEvent(event("checkout_session.payment.paid", { id: "cs_2", type: "checkout_session", attributes: { payments: [] } })),
    null,
  );
  assert.equal(
    readEvent(event("payment.refund.updated", { id: "ref_1", type: "refund", attributes: { payment_id: "pay_1", status: "new" } })),
    null,
  );
  assert.equal(readEvent(null), null);
});
