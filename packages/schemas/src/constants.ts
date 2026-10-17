// Mirrors the Postgres enums in supabase/migrations. Change both together.

export const BOOKING_STATUSES = [
  "held",
  "confirmed",
  "checked_in",
  "completed",
  "expired",
  "cancelled",
  "refunded",
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PERMIT_STAGES = [
  "lgu_pending",
  "pamb_pending",
  "guide_pending",
  "cleared",
  "rejected",
] as const;
export type PermitStage = (typeof PERMIT_STAGES)[number];

export const CLEARANCE_KINDS = ["medical", "orientation", "fees"] as const;
export type ClearanceKind = (typeof CLEARANCE_KINDS)[number];

export const CLEARANCE_STATUSES = ["missing", "submitted", "verified", "rejected"] as const;
export type ClearanceStatus = (typeof CLEARANCE_STATUSES)[number];

export const TRAIL_REGIONS = ["CAR", "CALABARZON", "Central Luzon"] as const;

/** Unpaid seats are released after this many minutes (enforced in hold_seats()). */
export const HOLD_MINUTES = 15;
/** Largest party one booking can hold (enforced in hold_seats()). */
export const MAX_PARTY_SIZE = 10;
/** Medical files are deleted this many days after a trip ends (provisional, see design doc). */
export const MEDICAL_RETENTION_DAYS = 30;
