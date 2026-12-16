// Payment provider seam. Screens call payForBooking() and nothing else, and
// app_config.payments_mode picks the provider (ADR 0004):
//   'mock': the test provider confirms the booking at once through mock_pay().
//   'live': PayMongo's checkout opens for GCash, Maya, or a card, and PayMongo's webhook
//           confirms the booking. The booking screen hears that live.
import { FunctionsHttpError } from '@supabase/supabase-js';
import * as WebBrowser from 'expo-web-browser';

import { supabase } from './supabase';

/** True while bookings are paid through the test provider. */
export async function paymentsTestMode(): Promise<boolean> {
  const { data, error } = await supabase.from('app_config').select('payments_mode').single();
  if (error) throw error;
  return data.payments_mode === 'mock';
}

/**
 * Pays for a held booking. Resolves true when it's confirmed already (test mode), or false
 * once PayMongo's checkout closes, before its webhook may have confirmed it.
 */
export async function payForBooking(bookingId: string): Promise<boolean> {
  if (await paymentsTestMode()) {
    const { error } = await supabase.rpc('mock_pay', { p_booking_id: bookingId });
    if (error) throw error;
    return true;
  }

  const { data, error } = await supabase.functions.invoke<{ url: string }>('create-checkout', {
    body: { booking_id: bookingId },
  });
  if (error instanceof FunctionsHttpError) {
    // The function answers { error: <hint> }, which errorMessage() explains.
    const body = (await (error.context as Response).json().catch(() => null)) as {
      error?: string;
    } | null;
    throw Object.assign(new Error('Checkout failed'), { hint: body?.error ?? 'checkout_failed' });
  }
  if (error || !data) throw error ?? new Error('No checkout');
  await WebBrowser.openBrowserAsync(data.url);
  return false;
}
