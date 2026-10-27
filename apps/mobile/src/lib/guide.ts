import type { BookingStatus, ClearanceStatus, PermitStage } from '@akyatph/schemas';

import { UserFacingError } from './errors';
import { supabase } from './supabase';

// Guides link their account with a code from their operator (claim_guide_code()), then
// see the trips whose permit names them. Everything goes through the guide_* functions,
// which hand over only what a guide needs on the mountain (see the guide app migration).

/** A row of guide_trips(). The generated types miss which columns can be null. */
export type GuideTrip = {
  expedition_id: string;
  title: string;
  start_date: string;
  end_date: string;
  status: 'draft' | 'published' | 'cancelled' | 'completed';
  meeting_point: string | null;
  meeting_at: string | null;
  trail_name: string;
  trail_slug: string;
  trail_masl: number;
  operator_name: string;
  permit_stage: PermitStage;
  hikers: number;
  checked_in: number;
};

/** A row of guide_manifest(): one hiker on a paid booking. */
export type ManifestHiker = {
  booking_id: string;
  reference: string;
  booking_status: BookingStatus;
  seats: number;
  checked_in_at: string | null;
  participant_id: string;
  full_name: string;
  age: number;
  phone: string | null;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  is_booker: boolean;
  medical: ClearanceStatus | null;
  orientation: ClearanceStatus | null;
  fees: ClearanceStatus | null;
};

/** The operators this account guides for (RLS shows staff every guide, so filter by user). */
export async function fetchGuideRecords(userId: string) {
  const { data, error } = await supabase
    .from('guides')
    .select('id, operator:operators(name)')
    .eq('user_id', userId);
  if (error) throw error;
  return data;
}

export async function fetchGuideTrips(): Promise<GuideTrip[]> {
  const { data, error } = await supabase.rpc('guide_trips');
  if (error) throw error;
  return data as GuideTrip[];
}

export async function fetchManifest(expeditionId: string): Promise<ManifestHiker[]> {
  const { data, error } = await supabase.rpc('guide_manifest', { p_expedition_id: expeditionId });
  if (error) throw error;
  return data as ManifestHiker[];
}

/** Links the account to the guide record behind the code. Returns the operator's name. */
export async function claimGuideCode(code: string): Promise<string> {
  const { data, error } = await supabase.rpc('claim_guide_code', { p_code: code });
  if (error) throw error;
  return data[0]?.operator_name ?? 'your operator';
}

/** Stops guiding for an operator in the app. */
export async function leaveGuideRecord(guideId: string) {
  const { error } = await supabase.rpc('revoke_guide_access', { p_guide_id: guideId });
  if (error) throw error;
}

export async function checkInBooking(bookingId: string) {
  const { error } = await supabase.rpc('check_in_booking', { p_booking_id: bookingId });
  if (error) throw error;
}

/** Bookings of a hiker list, in list order, each with its hikers. */
export function groupByBooking(hikers: ManifestHiker[]) {
  const groups = new Map<string, { booking: ManifestHiker; hikers: ManifestHiker[] }>();
  for (const h of hikers) {
    const group = groups.get(h.booking_id);
    if (group) group.hikers.push(h);
    else groups.set(h.booking_id, { booking: h, hikers: [h] });
  }
  return [...groups.values()];
}

/** Where a trip stands on the trail: when it's due back, and whether the group is out. */
export async function fetchReturnStatus(expeditionId: string) {
  const { data, error } = await supabase.rpc('trip_return_status', { p_expedition: expeditionId });
  if (error) throw error;
  return data[0] ?? null;
}

/** Checks the group out once everyone is back (or undoes it). */
export async function markGroupReturned(expeditionId: string, returned = true) {
  const { error } = await supabase.rpc('mark_group_returned', {
    p_expedition: expeditionId,
    p_returned: returned,
  });
  if (error) throw new UserFacingError(error.message || "That didn't save. Try again.");
}
