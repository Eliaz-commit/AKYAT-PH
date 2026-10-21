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

export const TRAIL_STATUSES = ["open", "restricted", "closed"] as const;
export type TrailStatus = (typeof TRAIL_STATUSES)[number];

export const WAYPOINT_KINDS = [
  "jump_off",
  "ranger_station",
  "camp",
  "water",
  "summit",
  "viewpoint",
] as const;
export type WaypointKind = (typeof WAYPOINT_KINDS)[number];

export const OPERATOR_DOCUMENTS = [
  "dot_accreditation",
  "mayors_permit",
  "business_registration",
] as const;
export type OperatorDocument = (typeof OPERATOR_DOCUMENTS)[number];

/** Unpaid seats are released after this many minutes (enforced in hold_seats()). */
export const HOLD_MINUTES = 15;
/** Largest party one booking can hold (enforced in hold_seats()). */
export const MAX_PARTY_SIZE = 10;
/** Medical files are deleted this many days after a trip ends (provisional, see design doc). */
export const MEDICAL_RETENTION_DAYS = 30;

/** What a plant photo shows (the plant_finds.organ check). 'auto' lets Pl@ntNet decide. */
export const PLANT_ORGANS = ["flower", "leaf", "auto"] as const;
export type PlantOrgan = (typeof PLANT_ORGANS)[number];

/** Plant identifications each hiker gets per Manila day (enforced in claim_plant_identification()). */
export const PLANT_IDS_PER_DAY = 30;

/** Mirrors the notifications.kind check in the notifications migration. Change both together. */
export const NOTIFICATION_KINDS = [
  "booking_confirmed",
  "booking_expired",
  "booking_cancelled",
  "permit_updated",
  "clearance_reviewed",
  "trip_completed",
  "review_replied",
  "booking_paid",
  "booking_cancelled_by_hiker",
  "clearance_submitted",
  "review_posted",
  "member_joined",
  "operator_verification",
  "operator_registered",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
