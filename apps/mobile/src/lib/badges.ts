import {
  badgeProgress as rules,
  climbTotals,
  type BadgeId,
  type Climb,
} from '@akyatph/schemas';

import type { IconName } from '@/components/ui';

// The badge rules live in packages/schemas, shared with the website; the app adds icons.

export type { Climb };
export { climbTotals };

const ICONS: Record<BadgeId, IconName> = {
  'first-summit': 'flag-checkered',
  'cloud-chaser': 'weather-cloudy',
  'two-thousand': 'image-filter-hdr',
  'cordillera-3': 'numeric-3-circle-outline',
  overnighter: 'tent',
  'major-climber': 'fire',
  explorer: 'compass-outline',
  'trail-regular': 'medal-outline',
};

/** Every badge with its progress and icon, earned ones first, then the closest. */
export function badgeProgress(climbs: Climb[]) {
  return rules(climbs).map((badge) => ({ ...badge, icon: ICONS[badge.id] }));
}
