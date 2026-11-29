import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, CalendarDays } from "lucide-react";
import type { TrailSummary } from "@/lib/catalog";
import { formatDate, peso, place } from "@/lib/format";
import { DifficultyBadge } from "./difficulty-badge";
import { RatingSummary } from "./stars";
import { TrailPhoto } from "./trail-photo";

/** `index` (its place in a grid) makes the card rise in on first load, after the ones before it. */
export function TrailCard({ trail, index }: { trail: TrailSummary; index?: number }) {
  return (
    <article
      className={`group relative flex flex-col overflow-hidden rounded-card border border-line bg-surface-elevated transition-shadow hover:shadow-raised ${index === undefined ? "" : "enter-up"}`}
      style={index === undefined ? undefined : ({ "--i": index } as CSSProperties)}
    >
      <TrailPhoto
        trail={trail}
        alt={trail.name}
        sizes="(min-width: 1024px) 360px, (min-width: 640px) 50vw, 100vw"
        scrim
        className="h-48"
      >
        <div className="absolute inset-x-3 top-3 flex justify-between gap-2">
          <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-terracotta">
            ▲ {trail.masl.toLocaleString("en-PH")} MASL
          </span>
          <DifficultyBadge level={trail.difficulty} />
        </div>
        <p className="absolute inset-x-3 bottom-3 text-sm font-semibold text-white/90">
          {place(trail)}
        </p>
      </TrailPhoto>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <h3 className="text-lg leading-6 font-semibold">
          <Link href={`/trails/${trail.slug}`} className="after:absolute after:inset-0">
            {trail.name}
          </Link>
        </h3>
        {trail.summary && (
          <p className="line-clamp-2 text-[15px] leading-[22px]">{trail.summary}</p>
        )}
        <RatingSummary rating={trail.rating} count={trail.reviewCount} />
        {trail.status !== "open" && (
          <p className="text-xs font-bold text-amber-text uppercase">
            Trail {trail.status === "closed" ? "closed" : "restricted"}
          </p>
        )}
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-line pt-3">
          {trail.nextTrip ? (
            <span className="flex items-center gap-1.5 text-sm font-semibold text-primary">
              <CalendarDays className="size-4" aria-hidden />
              Next: {formatDate(trail.nextTrip)}
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-sm text-muted">
              <CalendarDays className="size-4" aria-hidden />
              New dates soon
            </span>
          )}
          {trail.fromPrice !== null ? (
            <span className="text-right">
              <span className="block text-xs text-muted">from</span>
              <span className="font-headline text-lg font-bold text-ink">
                {peso(trail.fromPrice)}
              </span>
            </span>
          ) : (
            <span className="flex items-center gap-1 text-sm font-semibold text-primary">
              View trail
              <ArrowRight
                className="size-4 transition-transform duration-200 ease-out group-hover:translate-x-0.5"
                aria-hidden
              />
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
