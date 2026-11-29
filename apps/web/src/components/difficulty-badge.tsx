import { difficultyBand } from "@akyatph/ui-tokens";

const STYLES = {
  minor: "bg-primary-soft text-primary",
  moderate: "bg-amber-soft text-amber-text",
  major: "bg-terracotta/10 text-terracotta",
} as const;

const LABELS = { minor: "Minor", moderate: "Moderate", major: "Major" } as const;

export function DifficultyBadge({ level }: { level: number }) {
  const band = difficultyBand(level);
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-bold tracking-[0.04em] whitespace-nowrap uppercase ${STYLES[band]}`}
    >
      {LABELS[band]} {level}/9
    </span>
  );
}
