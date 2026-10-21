import type { PermitStage } from "@akyatph/schemas";
import { Pill, type Tone } from "./ui";

// Same steps and wording as the hiker's booking screen in the mobile app.
export const PERMIT_STEPS: {
  stage: Exclude<PermitStage, "rejected">;
  title: string;
  detail: string;
}[] = [
  { stage: "lgu_pending", title: "LGU endorsement", detail: "Municipal tourism office" },
  { stage: "pamb_pending", title: "PAMB permit", detail: "Protected Area Management Board" },
  { stage: "guide_pending", title: "Guide assignment", detail: "Accredited local guide" },
  { stage: "cleared", title: "Cleared to climb", detail: "Every permit is in place" },
];

export const PERMIT_STATUS: Record<PermitStage, { label: string; tone: Tone }> = {
  lgu_pending: { label: "LGU pending", tone: "warning" },
  pamb_pending: { label: "PAMB pending", tone: "warning" },
  guide_pending: { label: "Guide pending", tone: "warning" },
  cleared: { label: "Cleared", tone: "success" },
  rejected: { label: "Rejected", tone: "danger" },
};

export const PENDING_STAGES = ["lgu_pending", "pamb_pending", "guide_pending"] as const;

export function isPending(stage: PermitStage): boolean {
  return (PENDING_STAGES as readonly string[]).includes(stage);
}

/** 0–3 along PERMIT_STEPS; rejected permits have no position. */
export function stepIndex(stage: PermitStage): number {
  return PERMIT_STEPS.findIndex((s) => s.stage === stage);
}

/** Three short bars, one per pending stage, as in the Stitch operator overview. */
export function PermitProgress({ stage }: { stage: PermitStage }) {
  const at = stepIndex(stage);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className={`h-1.5 w-8 rounded-full ${
              stage === "rejected"
                ? "bg-danger"
                : i < at
                  ? "bg-primary"
                  : i === at
                    ? "bg-amber"
                    : "bg-line-strong"
            }`}
          />
        ))}
      </div>
      <span className="text-xs font-semibold text-body">{PERMIT_STATUS[stage].label}</span>
    </div>
  );
}

export function PermitPill({ stage }: { stage: PermitStage }) {
  const { label, tone } = PERMIT_STATUS[stage];
  return <Pill tone={tone}>{label}</Pill>;
}
