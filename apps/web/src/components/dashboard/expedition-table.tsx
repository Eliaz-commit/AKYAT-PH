"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import type { Enums } from "@akyatph/db";
import type { PermitStage } from "@akyatph/schemas";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { PermitProgress } from "./permit";
import { ExpeditionPill } from "./status";
import { EmptyState, Meter } from "./ui";

export type ExpeditionTableRow = {
  id: string;
  trailName: string;
  title: string;
  place: string;
  masl: number;
  difficulty: number;
  dates: string;
  length: string;
  seatsTaken: number;
  capacity: number;
  stage: PermitStage | null;
  status: Enums<"expedition_status">;
  /** Tab keys this row appears under, besides "all". */
  tags: string[];
};

export type Tab = { key: string; label: string };

export function ExpeditionTable({
  rows,
  tabs,
  emptyTitle,
  emptyText,
}: {
  rows: ExpeditionTableRow[];
  tabs: Tab[];
  emptyTitle: string;
  emptyText?: string;
}) {
  const [tab, setTab] = useState(tabs[0]?.key ?? "all");
  const count = (key: string) =>
    key === "all" ? rows.length : rows.filter((r) => r.tags.includes(key)).length;
  const shown = tab === "all" ? rows : rows.filter((r) => r.tags.includes(tab));

  return (
    <div>
      <div
        role="tablist"
        aria-label="Filter expeditions"
        className="flex gap-1 overflow-x-auto border-b border-line px-5 pt-1"
      >
        {tabs.map((t) => (
          <button
            key={t.key}
            role="tab"
            type="button"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition-colors ${
              tab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-muted hover:text-body"
            }`}
          >
            {t.label} <span className="ml-1 text-xs opacity-70">{count(t.key)}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="p-5">
          <EmptyState title={emptyTitle}>{emptyText}</EmptyState>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-line text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
                <th className="px-5 py-3 font-bold">Trail &amp; route</th>
                <th className="px-3 py-3 font-bold">Date</th>
                <th className="px-3 py-3 font-bold">Seats</th>
                <th className="px-3 py-3 font-bold">Permit</th>
                <th className="px-3 py-3 font-bold">Status</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr
                  key={r.id}
                  className="group relative border-b border-line last:border-0 hover:bg-surface"
                >
                  <td className="px-5 py-4">
                    <Link
                      href={`/operator/expeditions/${r.id}`}
                      className="font-semibold text-ink after:absolute after:inset-0 group-hover:text-primary"
                    >
                      {r.title}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="rounded-full border border-amber-border bg-amber-soft px-2 py-0.5 font-bold text-amber-text">
                        ▲ {r.masl.toLocaleString("en-PH")} MASL
                      </span>
                      <DifficultyBadge level={r.difficulty} />
                      <span>{r.place}</span>
                    </div>
                  </td>
                  <td className="px-3 py-4 whitespace-nowrap">
                    <p className="font-semibold text-ink">{r.dates}</p>
                    <p className="text-xs text-muted">{r.length}</p>
                  </td>
                  <td className="w-36 px-3 py-4">
                    <p className="mb-1.5 font-semibold text-ink">
                      {r.seatsTaken} / {r.capacity}
                    </p>
                    <Meter value={r.seatsTaken} max={r.capacity} />
                  </td>
                  <td className="px-3 py-4">{r.stage && <PermitProgress stage={r.stage} />}</td>
                  <td className="px-3 py-4">
                    <ExpeditionPill
                      status={r.status}
                      seatsTaken={r.seatsTaken}
                      capacity={r.capacity}
                    />
                  </td>
                  <td className="pr-4 text-muted">
                    <ChevronRight className="size-4" aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
