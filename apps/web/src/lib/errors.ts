// Database functions raise errors with a stable HINT code (see the booking and
// permit migration). Pages show these messages instead of raw Postgres text.

const MESSAGES: Record<string, string> = {
  // Hikers (same wording as the mobile app)
  consent_required: "Tick the consent box to book.",
  invalid_participants: "Some hiker details are missing.",
  invalid_party_size: "A booking holds 1 to 10 hikers.",
  not_bookable: "This trip is no longer open for booking.",
  seats_unavailable: "Not enough seats are left on this trip.",
  invalid_birthdate: "Check each hiker's birthdate. It can't be in the future.",
  not_payable: "This booking can no longer be paid.",
  refund_required: "Your hold ran out and the seats were taken. Any payment will be refunded.",
  mock_disabled: "Payment isn't available right now. Try again later.",
  payments_unavailable: "Payment isn't available right now. Try again later.",
  checkout_failed: "Payment couldn't start. Try again in a moment.",
  participant_not_found: "We couldn't find that hiker on your booking.",
  invalid_file_path: "The file didn't upload. Try again.",
  already_verified: "This certificate is already verified.",
  not_reviewable: "You can review a trip once it's over.",
  invalid_rating: "Pick a rating from 1 to 5 stars.",
  review_not_found: "We couldn't find that review.",
  // Operators and admins
  booking_not_found: "We couldn't find that booking.",
  not_cancellable: "This booking can no longer be cancelled.",
  not_confirmed: "Only paid bookings can check in.",
  permit_not_cleared: "Check-in opens once the permit has cleared.",
  too_early: "Check-in opens the day before the trip.",
  expedition_not_found: "We couldn't find that expedition.",
  reason_required: "Write a reason. Hikers will see it.",
  invalid_transition: "The permit already moved on. Refresh to see its stage.",
  guide_required: "Choose a guide before clearing the permit.",
  guide_not_found: "That guide isn't on your team.",
  clearance_not_found: "We couldn't find that clearance.",
  invalid_status: "That status can't be set here.",
  admin_only: "Only AkyatPH admins can do that.",
  operator_not_found: "We couldn't find that operator.",
  expedition_closed: "This trip is over or cancelled, so it can't change anymore.",
  owner_only: "Only the owner can do that.",
  last_owner: "An operator needs at least one owner. Make someone else an owner first.",
  member_not_found: "That person isn't on the team anymore.",
  already_member: "That person is already on an operator's team.",
  invalid_email: "That email doesn't look right.",
  invite_not_found: "This invite link doesn't work anymore. Ask the owner for a new one.",
  invite_used: "This invite was already used.",
  invite_expired: "This invite has expired. Ask the owner for a new one.",
  invite_wrong_email: "This invite is for a different email address.",
  not_signed_in: "Sign in first.",
  // Accounts
  account_has_paid_booking:
    "You have a paid trip coming up. Cancel it first, or wait until the trip is over.",
  account_only_owner:
    "You're the only owner of an operator. Make a teammate an owner first, or ask AkyatPH to close it.",
  // Payouts
  reference_required: "Enter the transfer reference.",
  payout_not_found: "We couldn't find that payout.",
  payout_already_paid: "This payout was already sent.",
  invalid_commission: "The commission is between 0% and 50%.",
  // Guides
  guide_already_linked: "This guide already uses the app.",
  guide_code_invalid: "That code doesn't match a guide.",
  guide_code_expired: "That code has expired. Ask the operator for a new one.",
};

// Postgres error codes for problems the form can explain.
const CODES: Record<string, string> = {
  "23505": "That name is already taken. Try another.",
  "42501": "You don't have permission to do that.",
  "23514": "Some values are out of range. Check the form and try again.",
};

export function errorMessage(
  error: unknown,
  fallback = "Something went wrong. Try again.",
): string {
  if (typeof error !== "object" || error === null) return fallback;
  const hint = "hint" in error ? String(error.hint) : "";
  const code = "code" in error ? String(error.code) : "";
  return MESSAGES[hint] ?? CODES[code] ?? fallback;
}
