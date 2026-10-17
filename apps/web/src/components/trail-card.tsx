import { DifficultyBadge } from "./difficulty-badge";

export type TrailSummary = {
  id: string;
  slug: string;
  name: string;
  province: string;
  municipality: string | null;
  masl: number;
  difficulty: number;
  typical_days: number;
  summary: string | null;
};

export function TrailCard({ trail }: { trail: TrailSummary }) {
  const place = [trail.municipality, trail.province].filter(Boolean).join(", ");
  return (
    <article className="flex flex-col gap-3 rounded-card border border-line bg-surface-elevated p-5 transition-shadow hover:shadow-raised">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg leading-6 font-semibold">{trail.name}</h2>
        <DifficultyBadge level={trail.difficulty} />
      </div>
      <p className="text-sm text-muted">{place}</p>
      {trail.summary && <p className="line-clamp-3 text-[15px] leading-[22px]">{trail.summary}</p>}
      <div className="mt-auto flex items-center gap-2 pt-2">
        <span className="rounded-full border border-amber-border bg-amber-soft px-2.5 py-1 text-xs font-bold text-amber-text">
          ▲ {trail.masl.toLocaleString("en-PH")} MASL
        </span>
        <span className="text-xs font-semibold text-muted">
          {trail.typical_days === 1 ? "Day hike" : `${trail.typical_days} days`}
        </span>
      </div>
    </article>
  );
}
