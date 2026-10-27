// Summit badges and climb totals, shared by the app and the website. Both are worked out
// from a hiker's completed trips; nothing is stored. Each app picks its own icon per badge.

/** A finished climb, as the badges see it. */
export type Climb = {
  slug: string;
  mountain: string;
  region: string;
  masl: number;
  difficulty: number;
  /** Calendar days on the trip, 1 for a day hike. */
  days: number;
};

export type BadgeRule = {
  id: BadgeId;
  name: string;
  /** How to earn it, in a few words. */
  goal: string;
  /** Progress toward it: `have` of `need`. Earned once have >= need. */
  progress: (climbs: Climb[]) => { have: number; need: number };
};

export type BadgeId =
  | "first-summit"
  | "cloud-chaser"
  | "two-thousand"
  | "cordillera-3"
  | "overnighter"
  | "major-climber"
  | "explorer"
  | "trail-regular";

const distinct = (values: string[]) => new Set(values).size;

export const BADGE_RULES: BadgeRule[] = [
  {
    id: "first-summit",
    name: "First Summit",
    goal: "Finish your first guided climb",
    progress: (c) => ({ have: Math.min(c.length, 1), need: 1 }),
  },
  {
    id: "cloud-chaser",
    name: "Cloud Chaser",
    goal: "Summit Mt. Pulag, Luzon's highest peak",
    progress: (c) => ({ have: c.some((x) => x.mountain === "Mt. Pulag") ? 1 : 0, need: 1 }),
  },
  {
    id: "two-thousand",
    name: "2,000 m Club",
    goal: "Stand on a summit over 2,000 MASL",
    progress: (c) => ({ have: c.some((x) => x.masl >= 2000) ? 1 : 0, need: 1 }),
  },
  {
    id: "cordillera-3",
    name: "Cordillera 3",
    goal: "Climb 3 different Cordillera trails",
    progress: (c) => ({
      have: Math.min(distinct(c.filter((x) => x.region === "CAR").map((x) => x.slug)), 3),
      need: 3,
    }),
  },
  {
    id: "overnighter",
    name: "Overnighter",
    goal: "Finish a climb of two days or more",
    progress: (c) => ({ have: c.some((x) => x.days >= 2) ? 1 : 0, need: 1 }),
  },
  {
    id: "major-climber",
    name: "Major Climber",
    goal: "Finish a major climb, 7/9 or harder",
    progress: (c) => ({ have: c.some((x) => x.difficulty >= 7) ? 1 : 0, need: 1 }),
  },
  {
    id: "explorer",
    name: "Region Hopper",
    goal: "Climb in 2 different regions",
    progress: (c) => ({ have: Math.min(distinct(c.map((x) => x.region)), 2), need: 2 }),
  },
  {
    id: "trail-regular",
    name: "Trail Regular",
    goal: "Finish 5 climbs",
    progress: (c) => ({ have: Math.min(c.length, 5), need: 5 }),
  },
];

/** Every badge with its progress, earned ones first (in list order), then the closest. */
export function badgeProgress(climbs: Climb[]) {
  return BADGE_RULES.map(({ progress, ...badge }) => {
    const { have, need } = progress(climbs);
    return { ...badge, have, need, earned: have >= need };
  }).sort((a, b) => Number(b.earned) - Number(a.earned) || b.have / b.need - a.have / a.need);
}

/** Days on a trip, counting both ends: 1 for a day hike. */
export function tripDays(startDate: string, endDate: string): number {
  const ms = Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/**
 * Distance and climbing from jump-off to summit, summed over finished trips' elevation
 * profiles (trails.elevation_profile: [{ km, m }, …]). Malformed profiles count as nothing.
 */
export function climbTotals(elevationProfiles: unknown[]) {
  let distance = 0;
  let gain = 0;
  for (const profile of elevationProfiles) {
    if (!Array.isArray(profile)) continue;
    const points = profile
      .filter(
        (p): p is { km: number; m: number } =>
          !!p && typeof p === "object" && Number.isFinite(p.km) && Number.isFinite(p.m),
      )
      .sort((a, b) => a.km - b.km);
    if (points.length < 2) continue;
    distance += points.at(-1)?.km ?? 0;
    points.forEach((p, i) => {
      const before = points[i - 1];
      if (before) gain += Math.max(0, p.m - before.m);
    });
  }
  return { distance, gain: Math.round(gain) };
}
