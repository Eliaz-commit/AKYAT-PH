"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Check, History, Lock, RotateCw, ShieldCheck, TriangleAlert } from "lucide-react";
import type { PermitStage } from "@akyatph/schemas";
import { inputClass } from "@/components/dashboard/field";
import { PERMIT_STEPS, stepIndex } from "@/components/dashboard/permit";
import { Card, buttonClass } from "@/components/dashboard/ui";
import { dateTime } from "@/lib/format";
import { advancePermit, type FormState } from "../../actions";

type PermitEvent = {
  id: number;
  from_stage: PermitStage | null;
  to_stage: PermitStage;
  note: string | null;
  created_at: string;
  /** "You", a teammate's name, or who else made the change. */
  actor: string;
};

type Guide = { id: string; full_name: string; accreditation_no: string | null };

const EVENT_LABELS: Record<PermitStage, string> = {
  lgu_pending: "Permit opened",
  pamb_pending: "LGU endorsed",
  guide_pending: "PAMB permit approved",
  cleared: "Cleared to climb",
  rejected: "Permit rejected",
};

// What moving on from each stage means, and the reference number it records.
const ADVANCE: Partial<
  Record<PermitStage, { to: PermitStage; button: string; refLabel?: string }>
> = {
  lgu_pending: { to: "pamb_pending", button: "Mark endorsed", refLabel: "Endorsement no." },
  pamb_pending: { to: "guide_pending", button: "Mark approved", refLabel: "PAMB permit no." },
  guide_pending: { to: "cleared", button: "Clear permit" },
};

export function PermitPanel({
  expeditionId,
  stage,
  lguRef,
  pambRef,
  guideName,
  rejectedReason,
  events,
  guides,
  locked,
}: {
  expeditionId: string;
  stage: PermitStage;
  lguRef: string | null;
  pambRef: string | null;
  guideName: string | null;
  rejectedReason: string | null;
  events: PermitEvent[];
  guides: Guide[];
  /** Cancelled or completed trips keep their permit as a record only. */
  locked: boolean;
}) {
  const at = stepIndex(stage);
  const rejected = stage === "rejected";
  const doneDetail = [
    lguRef ? `Endorsement no. ${lguRef}` : "Endorsed",
    pambRef ? `Permit no. ${pambRef}` : "Approved",
    guideName ? `Guide: ${guideName}` : "Guide assigned",
    "Every permit is in place",
  ];

  return (
    <Card id="permit" className="scroll-mt-6 p-5 md:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <div>
            <h2 className="text-xl font-semibold">Permit</h2>
            <p className="text-sm text-muted">
              Hikers see each stage on their booking as soon as you move it.
            </p>
          </div>
        </div>
      </div>

      {rejected && (
        <div className="mb-5 flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-danger">
          <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="font-semibold">Permit rejected</p>
            <p className="mt-0.5 text-sm">
              {rejectedReason ?? "No reason recorded."} The trip was cancelled and every paid
              booking refunded.
            </p>
          </div>
        </div>
      )}

      <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {PERMIT_STEPS.map((step, i) => {
          const done = !rejected && (i < at || stage === "cleared");
          const current = !rejected && i === at && stage !== "cleared";
          return (
            <li
              key={step.stage}
              className={`flex flex-col rounded-xl border p-4 ${
                done
                  ? "border-primary/30 bg-primary-soft/40"
                  : current
                    ? "border-2 border-amber bg-amber-soft/40"
                    : "border-dashed border-line-strong bg-surface"
              } ${rejected ? "opacity-60" : ""}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold tracking-[0.06em] uppercase ${
                    done
                      ? "bg-primary text-white"
                      : current
                        ? "bg-amber text-white"
                        : "bg-surface-sunken text-muted"
                  }`}
                >
                  {done ? <Check className="size-3" aria-hidden /> : null}
                  {!done && !current ? <Lock className="size-3" aria-hidden /> : null}
                  Stage {i + 1}
                </span>
                <span
                  className={`text-[11px] font-bold tracking-[0.06em] uppercase ${
                    done ? "text-primary" : current ? "text-amber-text" : "text-muted"
                  }`}
                >
                  {done ? "Done" : current ? "In progress" : "Waiting"}
                </span>
              </div>
              <p className="mt-3 font-semibold text-ink">{step.title}</p>
              <p className="text-sm text-muted">{done ? doneDetail[i] : step.detail}</p>
              {current && !locked && (
                <AdvanceForm expeditionId={expeditionId} stage={stage} guides={guides} />
              )}
            </li>
          );
        })}
      </ol>

      {!rejected && stage !== "cleared" && !locked && <RejectForm expeditionId={expeditionId} />}

      {events.length > 0 && (
        <details className="mt-5 border-t border-line pt-4">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-body">
            <History className="size-4" aria-hidden />
            Activity log ({events.length})
          </summary>
          <ol className="mt-3 flex flex-col gap-3">
            {events.map((ev) => (
              <li key={ev.id} className="flex gap-3 text-sm">
                <span
                  className="mt-1.5 size-2 shrink-0 rounded-full bg-primary-hover"
                  aria-hidden
                />
                <div>
                  <p className="font-semibold text-ink">{EVENT_LABELS[ev.to_stage]}</p>
                  {ev.note && <p className="text-muted">{ev.note}</p>}
                  <p className="text-xs text-muted">
                    {dateTime(ev.created_at)} · {ev.actor}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </details>
      )}
    </Card>
  );
}

function AdvanceForm({
  expeditionId,
  stage,
  guides,
}: {
  expeditionId: string;
  stage: PermitStage;
  guides: Guide[];
}) {
  const next = ADVANCE[stage]!;
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    advancePermit.bind(null, expeditionId, next.to),
    {},
  );

  if (stage === "guide_pending" && guides.length === 0) {
    return (
      <p className="mt-3 text-sm">
        <Link href="/operator/guides" className="font-semibold text-primary underline">
          Add an accredited guide
        </Link>{" "}
        to clear this permit.
      </p>
    );
  }

  return (
    <form action={formAction} className="mt-3 flex flex-col gap-2">
      {next.refLabel ? (
        <>
          <label htmlFor={`ref-${stage}`} className="text-xs font-semibold text-body">
            {next.refLabel} <span className="font-normal text-muted">(optional)</span>
          </label>
          <input id={`ref-${stage}`} name="ref" maxLength={60} className={`${inputClass} h-10`} />
        </>
      ) : (
        <>
          <label htmlFor="guide" className="text-xs font-semibold text-body">
            Lead guide
          </label>
          <select id="guide" name="guideId" required className={`${inputClass} h-10`}>
            <option value="">Choose a guide…</option>
            {guides.map((g) => (
              <option key={g.id} value={g.id}>
                {g.full_name}
                {g.accreditation_no ? ` · ${g.accreditation_no}` : ""}
              </option>
            ))}
          </select>
        </>
      )}
      {state.error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className={`${buttonClass("accent", "sm")} mt-1`}>
        {pending ? <RotateCw className="size-4 animate-spin" aria-hidden /> : null}
        {next.button}
      </button>
    </form>
  );
}

function RejectForm({ expeditionId }: { expeditionId: string }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    advancePermit.bind(null, expeditionId, "rejected"),
    {},
  );
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-sm font-semibold text-danger">
        The permit was rejected
      </summary>
      <form action={formAction} className="mt-3 flex max-w-xl flex-col gap-2">
        <p className="text-sm text-muted">
          This cancels the trip and refunds every paid booking. Hikers see your reason.
        </p>
        <label htmlFor="reject-note" className="sr-only">
          Reason
        </label>
        <textarea
          id="reject-note"
          name="note"
          required
          maxLength={450}
          rows={2}
          placeholder="PAMB closed the trail for rehabilitation."
          className={`${inputClass} h-auto py-2`}
        />
        {state.error && (
          <p role="alert" className="text-xs font-medium text-danger">
            {state.error}
          </p>
        )}
        <div>
          <button type="submit" disabled={pending} className={buttonClass("danger", "sm")}>
            Reject permit and cancel trip
          </button>
        </div>
      </form>
    </details>
  );
}
