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
  "payout_paid",
  "guide_assigned",
  "new_follower",
  "post_comment",
  "group_request",
  "group_approved",
  "post_reported",
  "trip_overdue",
  "trip_returned",
  "payment_refunded",
  "refund_failed",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export const PAYOUT_STATUSES = ["pending", "paid"] as const;
export type PayoutStatus = (typeof PAYOUT_STATUSES)[number];

/** A guide's app code works for this many days (set in create_guide_code()). */
export const GUIDE_CODE_DAYS = 7;
/** A guide's hiker list closes this many days after the trip ends (enforced in guide_manifest()). */
export const GUIDE_LIST_DAYS_AFTER = 3;

/** How a hiking group takes new members (the groups.join_policy check). */
export const GROUP_JOIN_POLICIES = ["open", "approval"] as const;
export type GroupJoinPolicy = (typeof GROUP_JOIN_POLICIES)[number];

/** A member's role in a group (the group_members.role check). */
export const GROUP_ROLES = ["owner", "admin", "member"] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

/** Photos per community post (the posts.photo_paths check). */
export const POST_PHOTOS_MAX = 4;
