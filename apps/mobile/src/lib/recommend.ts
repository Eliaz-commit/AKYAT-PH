import type { TrailSummary } from '@/components/trail-card';

/** A trail the hiker finished through AkyatPH. */
export type Climbed = { trailId: string; name: string; difficulty: number; province: string };

export type Pick = { trail: TrailSummary; reason: string };

/**
 * Up to three trails to try next, from what the hiker climbed and saved: a step up in
 * difficulty from their hardest climb, trails near ones they know, and trips that are open
 * now. Trails they climbed or saved already, and closed ones, are left out. Empty until the
 * hiker has climbed or saved something.
 */
export function recommend(
  trails: TrailSummary[],
  climbed: Climbed[],
  savedIds: ReadonlySet<string>,
): Pick[] {
  const saved = trails.filter((t) => savedIds.has(t.id));
  if (!climbed.length && !saved.length) return [];

  const done = new Set(climbed.map((c) => c.trailId));
  const hardest = climbed.reduce<Climbed | null>(
    (a, c) => (!a || c.difficulty > a.difficulty ? c : a),
    null,
  );
  const target = hardest
    ? Math.min(hardest.difficulty + 1, 9)
    : Math.round(saved.reduce((sum, t) => sum + t.difficulty, 0) / saved.length);

  const picks = trails
    .filter((t) => !done.has(t.id) && !savedIds.has(t.id) && t.status !== 'closed')
    .map((t) => {
      const nearSaved = saved.find((s) => s.province === t.province);
      const nearClimb = climbed.find((c) => c.province === t.province);
      let score = Math.max(0, 3 - Math.abs(t.difficulty - target));
      if (nearSaved || nearClimb) score += 2;
      if (t.nextTrip) score += 1.5;
      if (t.rating) score += t.rating / 5;

      const reason =
        hardest && t.difficulty === target && t.difficulty > hardest.difficulty
          ? `A step up from ${hardest.name}`
          : nearSaved
            ? `Near ${nearSaved.name}, which you saved`
            : nearClimb
              ? `Near ${nearClimb.name}, which you climbed`
              : t.difficulty === target
                ? 'Right at your level'
                : t.nextTrip
                  ? 'Trips open now'
                  : 'Worth a look';
      return { trail: t, reason, score };
    })
    .filter((p) => p.score > 1)
    .sort((a, b) => b.score - a.score);

  return picks.slice(0, 3).map(({ trail, reason }) => ({ trail, reason }));
}
