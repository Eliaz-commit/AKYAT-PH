# 0004. PayMongo checkout behind one server-side payment seam

Status: Accepted, 2026-12-16

## Context

The design doc commits to PayMongo for GCash, Maya, and cards. It also says only the payment
provider's callback moves a booking from held to confirmed, never the app, and that switching
from the test provider to PayMongo should be a configuration change. Any cancellation (by the
hiker, the operator, an admin, a cancelled trip, or a rejected permit) refunds every paid
booking in full.

PayMongo's secret key can't live in the app or the browser. Its checkout sessions don't expire
on their own. Its webhooks retry until they get a 2xx, and three events that run out of retries
turn the webhook off.

## Decision

- Three Edge Functions hold the key, and nothing else talks to PayMongo:
  - `create-checkout` is called by the hiker and checks the booking through `payable_booking()`.
  - `paymongo-webhook` is called by PayMongo and checks the HMAC in `Paymongo-Signature`.
  - `paymongo-refunds` is called by pg_cron with the project secret key.
- `app_config.payments_mode` picks the provider. With `mock`, `mock_pay()` confirms at once
  and the apps show "Test mode". With `live`, the apps open PayMongo's hosted checkout.
  Flipping the mode is the configuration change; no app release is needed.
- Hosted checkout, not the Payment Intents API: PayMongo shows the GCash, Maya, and card forms
  and handles 3-D Secure, so AkyatPH never handles card details.
- The webhook confirms through the same `confirm_booking_payment()` the test provider uses.
  Some payments can't be applied: the hold ran out and the seats are gone, the booking was
  already paid, or the amount is wrong. Those are recorded anyway with `refund_due_at` and
  refunded. Money is never kept without a booking.
- Refunds follow the payment's provider, not `payments_mode`. `_cancel_booking()` refunds test
  payments at once and marks PayMongo payments for `paymongo-refunds`. That function sends each
  refund with a fixed reason and note, never the hiker's own words.
  - PayMongo's refund webhook settles the refund.
  - If PayMongo refuses a refund, AkyatPH's admins are notified.
- The app opens checkout in the in-app browser and gives PayMongo no return links; Realtime
  updates the booking screen when the webhook lands. On the website, checkout returns to the
  booking page, which says it's confirming until the webhook lands.

## Consequences

- Checkout sessions stay open after a hold runs out. A hiker who pays late gets the seats back
  if they're still free, or an automatic refund. To expire sessions instead
  (`POST /checkout_sessions/{id}/expire`), AkyatPH would have to store each session.
- Every refund is a full refund. Each payment method has a refund window: 60 days for cards and
  180 for GCash. PayMongo refuses a refund past its window, and then an admin pays the hiker back
  outside PayMongo.
- A refund made in PayMongo's dashboard marks the payment refunded but doesn't cancel the
  booking. Cancel the booking in AkyatPH instead, which refunds it.
- Payouts still subtract only AkyatPH's commission, not PayMongo's fees, which the operator
  absorbs. Taking PayMongo's fee off each payment is the next step for payouts.
- Live payments need a verified PayMongo business. Until then, test keys run the whole flow with
  PayMongo's test payment methods.
