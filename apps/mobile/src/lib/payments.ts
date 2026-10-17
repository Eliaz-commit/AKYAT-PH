// Payment provider seam. Screens call payForBooking() and nothing else, so the
// provider can change without touching them.
//
// Today: the test provider (app_config.payments_mode = 'mock'), which confirms the
// booking at once through mock_pay(). Next: PayMongo, which opens a checkout for
// GCash, Maya, or a card and confirms the booking from its webhook.

import { supabase } from './supabase';

/** True while bookings are paid through the test provider. */
export const PAYMENTS_TEST_MODE = true;

export async function payForBooking(bookingId: string): Promise<void> {
  const { error } = await supabase.rpc('mock_pay', { p_booking_id: bookingId });
  if (error) throw error;
}
