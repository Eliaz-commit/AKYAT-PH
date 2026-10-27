import type { IconName } from '@/components/ui';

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

export type Badge = {
  id: string;
  name: string;
  icon: IconName;
  /** How to earn it, in a few words. */
  goal: string;
  /** Progress toward it: `have` of `need`. Earned once have >= need. */
  progress: (climbs: Climb[]) => { have: number; need: number };
};

const distinct = (values: string[]) => new Set(values).size;

/**
 * Summit badges, worked out from the hiker's completed trips. Nothing is stored: a badge
 * shows as soon as an operator marks a trip completed.
 */
export const BADGES: Badge[] = [
  {
    id: 'first-summit',
    name: 'First Summit',
    icon: 'flag-checkered',
    goal: 'Finish your first guided climb',
    progress: (c) => ({ have: Math.min(c.length, 1), need: 1 }),
  },
  {
    id: 'cloud-chaser',
    name: 'Cloud Chaser',
    icon: 'weather-cloudy',
    goal: "Summit Mt. Pulag, Luzon's highest peak",
    progress: (c) => ({ have: c.some((x) => x.mountain === 'Mt. Pulag') ? 1 : 0, need: 1 }),
  },
  {
    id: 'two-thousand',
    name: '2,000 m Club',
    icon: 'image-filter-hdr',
    goal: 'Stand on a summit over 2,000 MASL',
    progress: (c) => ({ have: c.some((x) => x.masl >= 2000) ? 1 : 0, need: 1 }),
  },
  {
    id: 'cordillera-3',
    name: 'Cordillera 3',
    icon: 'numeric-3-circle-outline',
    goal: 'Climb 3 different Cordillera trails',
    progress: (c) => ({
      have: Math.min(distinct(c.filter((x) => x.region === 'CAR').map((x) => x.slug)), 3),
      need: 3,
    }),
  },
  {
    id: 'overnighter',
    name: 'Overnighter',
    icon: 'tent',
    goal: 'Finish a climb of two days or more',
    progress: (c) => ({ have: c.some((x) => x.days >= 2) ? 1 : 0, need: 1 }),
  },
  {
    id: 'major-climber',
    name: 'Major Climber',
    icon: 'fire',
    goal: 'Finish a major climb, 7/9 or harder',
    progress: (c) => ({ have: c.some((x) => x.difficulty >= 7) ? 1 : 0, need: 1 }),
  },
  {
    id: 'explorer',
    name: 'Region Hopper',
    icon: 'compass-outline',
    goal: 'Climb in 2 different regions',
    progress: (c) => ({ have: Math.min(distinct(c.map((x) => x.region)), 2), need: 2 }),
  },
  {
    id: 'trail-regular',
    name: 'Trail Regular',
    icon: 'medal-outline',
    goal: 'Finish 5 climbs',
    progress: (c) => ({ have: Math.min(c.length, 5), need: 5 }),
  },
];

/** Every badge with its progress, earned ones first (in list order), then the closest. */
export function badgeProgress(climbs: Climb[]) {
  return BADGES.map((badge) => {
    const { have, need } = badge.progress(climbs);
    return { ...badge, have, need, earned: have >= need };
  }).sort((a, b) => Number(b.earned) - Number(a.earned) || b.have / b.need - a.have / a.need);
}
