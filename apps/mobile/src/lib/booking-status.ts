import type { BookingStatus } from '@akyatph/schemas';

import type { BadgeTone } from '@/components/ui';

export const BOOKING_STATUS: Record<BookingStatus, { label: string; tone: BadgeTone }> = {
  held: { label: 'Awaiting payment', tone: 'warning' },
  confirmed: { label: 'Confirmed', tone: 'success' },
  checked_in: { label: 'Checked in', tone: 'success' },
  completed: { label: 'Completed', tone: 'neutral' },
  expired: { label: 'Hold expired', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
  refunded: { label: 'Refunded', tone: 'neutral' },
};

/** Bookings that still hold seats and can change (pay, upload, cancel). */
export function isActive(status: BookingStatus): boolean {
  return status === 'held' || status === 'confirmed';
}
