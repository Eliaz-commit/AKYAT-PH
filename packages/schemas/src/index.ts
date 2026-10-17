import { z } from "zod";
import { MAX_PARTY_SIZE } from "./constants";

export * from "./constants";
export * from "./dates";

// Philippine mobile numbers: 09XXXXXXXXX or +639XXXXXXXXX.
export const phPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+63|0)9\d{9}$/, "Use a PH mobile number, like 09171234567");

export const signInSchema = z.object({
  email: z.email(),
  password: z.string().min(8, "At least 8 characters"),
});
export type SignInInput = z.infer<typeof signInSchema>;

export const signUpSchema = signInSchema.extend({
  fullName: z.string().trim().min(2).max(120),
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

export const participantInputSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  birthdate: z.iso.date(),
  phone: phPhoneSchema.optional(),
  emergencyContactName: z.string().trim().min(2).max(120),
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
