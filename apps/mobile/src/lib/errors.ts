// Database functions raise errors with a stable HINT code (see the booking and
// permit migration). Screens show these messages instead of raw Postgres text.

const MESSAGES: Record<string, string> = {
  not_signed_in: 'Sign in to book.',
  consent_required: 'Tick the consent box to book.',
  invalid_participants: 'Some hiker details are missing.',
  invalid_party_size: 'A booking holds 1 to 10 hikers.',
  not_bookable: 'This trip is no longer open for booking.',
  seats_unavailable: 'Not enough seats are left on this trip.',
  booking_not_found: "We couldn't find that booking.",
  not_cancellable: 'This booking can no longer be cancelled.',
  not_payable: 'This booking can no longer be paid.',
  refund_required: 'Your hold ran out and the seats were taken. Any payment will be refunded.',
  mock_disabled: "Payment isn't available right now. Try again later.",
  participant_not_found: "We couldn't find that hiker on your booking.",
  invalid_file_path: "The file didn't upload. Try again.",
  already_verified: 'This certificate is already verified.',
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
