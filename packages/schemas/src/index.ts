import { z } from "zod";
import { MAX_PARTY_SIZE, TRAIL_STATUSES, WAYPOINT_KINDS } from "./constants";
import { manilaToday } from "./dates";

export * from "./constants";
export * from "./badges";
export * from "./dates";

// Philippine mobile numbers: 09XXXXXXXXX or +639XXXXXXXXX.
export const phPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+63|0)9\d{9}$/, "Use a PH mobile number, like 09171234567");

export const signInSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(8, "At least 8 characters"),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
});
export type SignUpInput = z.infer<typeof signUpSchema>;

// The hiker's own details, used to pre-fill the booker on new bookings.
export const profileInputSchema = z.object({
  fullName: z.string().trim().min(2, "Enter your full name").max(120),
  phone: phPhoneSchema.optional(),
  emergencyContactName: z
    .string()
    .trim()
    .min(2, "Enter your emergency contact's name")
    .max(120)
    .optional(),
  emergencyContactPhone: phPhoneSchema.optional(),
});
export type ProfileInput = z.infer<typeof profileInputSchema>;

// A real birthdate: not in the future and not over 120 years ago. hold_seats checks the same.
export const birthdateSchema = z.iso
  .date({ error: "Use YYYY-MM-DD, like 1998-04-12" })
  .refine((d) => d <= manilaToday(), "Birthdate can't be in the future")
  .refine((d) => {
    const today = manilaToday();
    return d >= `${Number(today.slice(0, 4)) - 120}${today.slice(4)}`;
  }, "Check the year of birth");

export const participantInputSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the full name on their ID").max(120),
  birthdate: birthdateSchema,
  phone: phPhoneSchema.optional(),
  emergencyContactName: z.string().trim().min(2, "Enter an emergency contact's name").max(120),
  emergencyContactPhone: phPhoneSchema,
  isBooker: z.boolean().default(false),
});
export type ParticipantInput = z.infer<typeof participantInputSchema>;

export const holdSeatsInputSchema = z
  .object({
    expeditionId: z.uuid(),
    participants: z.array(participantInputSchema).min(1).max(MAX_PARTY_SIZE),
    // Data Privacy Act: explicit consent to process medical and contact data for this trip.
    consent: z.literal(true, { error: "Consent is required to book" }),
  })
  .refine((v) => v.participants.filter((p) => p.isBooker).length <= 1, {
    message: "Only one participant can be the booker",
    path: ["participants"],
  });
export type HoldSeatsInput = z.infer<typeof holdSeatsInputSchema>;

export const trailFiltersSchema = z.object({
  q: z.string().trim().max(80).optional(),
  region: z.string().max(40).optional(),
  difficultyMin: z.coerce.number().int().min(1).max(9).optional(),
  difficultyMax: z.coerce.number().int().min(1).max(9).optional(),
});
export type TrailFilters = z.infer<typeof trailFiltersSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || undefined)
    .optional();

// An operator's sign-up details. The admin checks the three registration numbers by hand
// before verifying (design doc: DOT accreditation, mayor's permit, DTI or SEC registration).
export const operatorInputSchema = z.object({
  name: z.string().trim().min(2, "Enter your business name").max(120),
  contactEmail: z.email("Enter an email hikers and AkyatPH can reach"),
  contactPhone: phPhoneSchema,
  dotAccreditationNo: z.string().trim().min(3, "Enter your DOT accreditation number").max(60),
  mayorsPermitNo: z.string().trim().min(3, "Enter your mayor's permit number").max(60),
  businessRegistrationNo: z
    .string()
    .trim()
    .min(3, "Enter your DTI or SEC registration number")
    .max(60),
});
export type OperatorInput = z.infer<typeof operatorInputSchema>;

export const itineraryStepSchema = z.object({
  day: z.coerce.number().int().min(1).max(7),
  time: z
    .string()
    .trim()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, like 04:30"),
  activity: z.string().trim().min(2).max(160),
});
export type ItineraryStep = z.infer<typeof itineraryStepSchema>;

export const expeditionInputSchema = z
  .object({
    trailId: z.uuid("Choose a trail"),
    title: z.string().trim().min(3, "At least 3 characters").max(140),
    startDate: z.iso.date("Choose a start date"),
    endDate: z.iso.date("Choose an end date"),
    capacity: z.coerce.number().int().min(1, "At least 1 seat").max(200, "At most 200 seats"),
    minParticipants: z.coerce.number().int().min(1).max(200),
    pricePhp: z.coerce.number().min(0, "Price can't be negative").max(99_999_999),
    meetingPoint: optionalText(200),
    // datetime-local value, read as Manila time.
    meetingAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
      .optional()
      .or(z.literal("").transform(() => undefined)),
    // When the group should be back down, also Manila time. Empty: 8:00 PM on the last day.
    returnBy: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
      .optional()
      .or(z.literal("").transform(() => undefined)),
    inclusions: z.array(z.string().trim().min(1).max(80)).max(20),
    itinerary: z.array(itineraryStepSchema).max(40),
  })
  .refine((v) => v.endDate >= v.startDate, {
    message: "The trip can't end before it starts",
    path: ["endDate"],
  })
  .refine((v) => v.minParticipants <= v.capacity, {
    message: "Can't be more than the seats",
    path: ["minParticipants"],
  });
export type ExpeditionInput = z.infer<typeof expeditionInputSchema>;

// An admin's edits to a trail in the catalog.
export const trailInputSchema = z.object({
  name: z.string().trim().min(3, "At least 3 characters").max(120),
  slug: z
    .string()
    .trim()
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Lowercase words joined by hyphens, like mt-pulag-ambangeg"),
  mountain: z.string().trim().min(2, "Enter the mountain").max(120),
  region: z.string().trim().min(2, "Enter the region").max(60),
  province: z.string().trim().min(2, "Enter the province").max(60),
  municipality: optionalText(80),
  masl: z.coerce.number().int().min(1, "Above sea level, in meters").max(3500),
  difficulty: z.coerce.number().int().min(1).max(9),
  trailClass: optionalText(20),
  typicalDays: z.coerce.number().int().min(1).max(7),
  hoursToSummit: optionalText(20),
  summary: optionalText(1200),
  sourceUrl: z
    .url("Enter a full link, starting with https://")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  status: z.enum(TRAIL_STATUSES),
  isPublished: z.boolean(),
});
export type TrailInput = z.infer<typeof trailInputSchema>;

// A guide's app code as they type it: spaces, dashes, and lowercase are fine. The 8
// characters leave out 0, O, 1, I, and L (see new_guide_code()).
export const guideCodeSchema = z
  .string()
  .transform((v) => v.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .pipe(z.string().regex(/^[A-HJKMNP-Z2-9]{8}$/, "Enter the 8-character code from your operator"));

/** "K7MPQ2XR" → "K7MP-Q2XR", easier to read out and type. */
export function formatGuideCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

export const waypointInputSchema = z.object({
  kind: z.enum(WAYPOINT_KINDS),
  name: z.string().trim().min(2, "Name the stop").max(120),
  elevationM: z.coerce.number().int().min(0).max(3500).nullable(),
  kmFromStart: z.coerce.number().min(0).max(999).nullable(),
});
export type WaypointInput = z.infer<typeof waypointInputSchema>;
