import assert from "node:assert/strict";
import { test } from "node:test";

import {
  badgeProgress,
  birthdateSchema,
  climbTotals,
  holdSeatsInputSchema,
  manilaToday,
  phPhoneSchema,
  type Climb,
} from "./index";

const hiker = {
  fullName: "Juan dela Cruz",
  birthdate: "1995-05-05",
  emergencyContactName: "Maria dela Cruz",
  emergencyContactPhone: "09171234567",
  isBooker: true,
};
const booking = {
  expeditionId: "8f2c1a4e-3b5d-4c6e-9f7a-1b2c3d4e5f60",
  participants: [hiker],
  consent: true,
};

test("manilaToday is the date in UTC+8, not the device's", () => {
  // 16:30 UTC is already 00:30 the next day in Manila.
  assert.equal(manilaToday(new Date("2026-12-16T16:30:00Z")), "2026-12-17");
  assert.equal(manilaToday(new Date("2026-12-16T15:59:00Z")), "2026-12-16");
});

test("birthdates must be real: not in the future, not over 120 years ago", () => {
  const today = manilaToday();
  const year = Number(today.slice(0, 4));
  assert.ok(birthdateSchema.safeParse(today).success);
  assert.ok(birthdateSchema.safeParse("1998-04-12").success);
  assert.ok(birthdateSchema.safeParse(`${year - 120}${today.slice(4)}`).success);
  assert.ok(!birthdateSchema.safeParse(`${year + 1}${today.slice(4)}`).success);
  assert.ok(!birthdateSchema.safeParse(`${year - 121}${today.slice(4)}`).success);
  const typo = birthdateSchema.safeParse("98-4-12");
  assert.ok(!typo.success);
  assert.match(typo.error.issues[0]?.message ?? "", /YYYY-MM-DD/);
});

test("PH mobile numbers take 09 or +639 and eleven digits", () => {
  assert.ok(phPhoneSchema.safeParse("09171234567").success);
  assert.ok(phPhoneSchema.safeParse("+639171234567").success);
  assert.ok(!phPhoneSchema.safeParse("0917123456").success);
  assert.ok(!phPhoneSchema.safeParse("12345").success);
});

test("a booking needs consent and at most one booker", () => {
  assert.ok(holdSeatsInputSchema.safeParse(booking).success);
  assert.ok(!holdSeatsInputSchema.safeParse({ ...booking, consent: false }).success);
  assert.ok(
    !holdSeatsInputSchema.safeParse({ ...booking, participants: [hiker, hiker] }).success,
  );
});

test("participant errors are written for people, not zod defaults", () => {
  const result = holdSeatsInputSchema.safeParse({
    ...booking,
    participants: [{ ...hiker, fullName: "A", emergencyContactName: "" }],
  });
  assert.ok(!result.success);
  const messages = result.error.issues.map((i) => i.message);
  assert.ok(messages.includes("Enter the full name on their ID"));
  assert.ok(messages.includes("Enter an emergency contact's name"));
  assert.ok(messages.every((m) => !m.startsWith("Too small")));
});

test("badges: earned ones first, progress capped at the goal", () => {
  const pulag: Climb = {
    slug: "pulag-ambangeg",
    mountain: "Mt. Pulag",
    region: "CAR",
    masl: 2922,
    difficulty: 3,
    days: 2,
  };
  const badges = badgeProgress([pulag, pulag]);
  const earned = badges.filter((b) => b.earned).map((b) => b.id);
  assert.deepEqual(earned.sort(), ["cloud-chaser", "first-summit", "overnighter", "two-thousand"]);
  assert.ok(badges.slice(0, earned.length).every((b) => b.earned));
  // The same trail twice is still one Cordillera trail.
  assert.equal(badges.find((b) => b.id === "cordillera-3")?.have, 1);
  assert.equal(badgeProgress([]).filter((b) => b.earned).length, 0);
});

test("climb totals sum distance and uphill only, skipping bad profiles", () => {
  const profile = [
    { km: 0, m: 2400 },
    { km: 2, m: 2600 },
    { km: 3, m: 2550 },
    { km: 5, m: 2900 },
  ];
  assert.deepEqual(climbTotals([profile, null, [{ km: 1, m: 5 }], "junk"]), {
    distance: 5,
    gain: 550,
  });
});
