import { isAuthRetryableFetchError, type AuthError } from '@supabase/supabase-js';

// Database functions raise errors with a stable HINT code (see the booking and
// permit migration). Screens show these messages instead of raw Postgres text.

const MESSAGES: Record<string, string> = {
  not_signed_in: 'Sign in to book.',
  consent_required: 'Tick the consent box to book.',
  invalid_participants: 'Some hiker details are missing.',
  invalid_party_size: 'A booking holds 1 to 10 hikers.',
  not_bookable: 'This trip is no longer open for booking.',
  seats_unavailable: 'Not enough seats are left on this trip.',
  invalid_birthdate: "Check each hiker's birthdate. It can't be in the future.",
  booking_not_found: "We couldn't find that booking.",
  not_cancellable: 'This booking can no longer be cancelled.',
  not_payable: 'This booking can no longer be paid.',
  refund_required: 'Your hold ran out and the seats were taken. Any payment will be refunded.',
  mock_disabled: "Payment isn't available right now. Try again later.",
  payments_unavailable: "Payment isn't available right now. Try again later.",
  checkout_failed: "Payment couldn't start. Try again in a moment.",
  participant_not_found: "We couldn't find that hiker on your booking.",
  invalid_file_path: "The file didn't upload. Try again.",
  already_verified: 'This certificate is already verified.',
  not_reviewable: "You can review a trip once it's over.",
  invalid_rating: 'Pick a rating from 1 to 5 stars.',
  review_not_found: "We couldn't find that review.",
  // Deleting an account
  account_has_paid_booking:
    'You have a paid trip coming up. Cancel it first, or wait until the trip is over.',
  account_only_owner:
    "You're the only owner of an operator. Make a teammate an owner on the AkyatPH website first.",
  // Guides
  guide_code_invalid: "That code doesn't match a guide. Check it with your operator.",
  guide_code_expired: 'That code has expired. Ask your operator for a new one.',
  guide_already_linked: 'You already guide for this operator.',
  guide_not_found: "We couldn't find that guide record.",
  expedition_not_found: "This trip isn't on your guide list anymore.",
  manifest_closed: 'The hiker list closed 3 days after the trip.',
  not_confirmed: 'Only paid bookings can check in.',
  permit_not_cleared: 'Check-in opens once the permit has cleared.',
  too_early: 'Check-in opens the day before the trip.',
};

export function errorMessage(
  error: unknown,
  fallback = 'Something went wrong. Try again.',
): string {
  if (error instanceof UserFacingError) return error.message;
  const hint =
    typeof error === 'object' && error !== null && 'hint' in error ? String(error.hint) : '';
  return MESSAGES[hint] ?? fallback;
}

/** An error whose message is already written for the hiker. */
export class UserFacingError extends Error {}

/** Sign-in and sign-up errors, keeping "no connection" apart from "wrong password". */
export function authErrorMessage(error: AuthError): string {
  if (isAuthRetryableFetchError(error))
    return "Can't reach AkyatPH. Check your connection and try again.";
  if (error.code === 'invalid_credentials')
    return "That email and password don't match an account.";
  return error.message;
}
