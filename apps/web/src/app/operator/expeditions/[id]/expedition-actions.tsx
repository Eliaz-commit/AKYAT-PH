"use client";

import { useActionState, useState, useTransition } from "react";
import { Lock, Send } from "lucide-react";
import type { Enums } from "@akyatph/db";
import { FormMessage, inputClass } from "@/components/dashboard/field";
import { Card, Eyebrow, buttonClass } from "@/components/dashboard/ui";
import { cancelExpedition, deleteDraft, publishExpedition, type FormState } from "../../actions";

export function PublishButton({
  expeditionId,
  verified,
}: {
  expeditionId: string;
  verified: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending || !verified}
        onClick={() =>
          startTransition(async () => setResult(await publishExpedition(expeditionId)))
        }
        className={buttonClass("primary")}
        title={verified ? undefined : "Publishing unlocks once AkyatPH verifies you"}
      >
        {verified ? (
          <Send className="size-4" aria-hidden />
        ) : (
          <Lock className="size-4" aria-hidden />
        )}
        Publish
      </button>
      {result.error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {result.error}
        </p>
      )}
    </div>
  );
}

export function DangerZone({
  expeditionId,
  status,
  activeBookings,
}: {
  expeditionId: string;
  status: Enums<"expedition_status">;
  activeBookings: number;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    cancelExpedition.bind(null, expeditionId),
    {},
  );
  const [deleting, startDelete] = useTransition();
  const [deleteResult, setDeleteResult] = useState<FormState>({});

  if (status === "draft") {
    return (
      <Card className="p-5">
        <Eyebrow>Draft</Eyebrow>
        <p className="mt-2 text-sm text-muted">
          Nobody can see a draft. Delete it if you won&apos;t run it.
        </p>
        <button
          type="button"
          disabled={deleting}
          onClick={() => {
            if (window.confirm("Delete this draft? This can't be undone.")) {
              startDelete(async () => setDeleteResult(await deleteDraft(expeditionId)));
            }
          }}
          className={`${buttonClass("danger", "sm")} mt-3`}
        >
          Delete draft
        </button>
        <div className="mt-2">
          <FormMessage error={deleteResult.error} />
        </div>
      </Card>
    );
  }

  if (status !== "published") return null;

  return (
    <Card className="border-red-200 p-5">
      <Eyebrow className="text-danger">Cancel expedition</Eyebrow>
      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-semibold text-danger">
          Cancel this trip…
        </summary>
        <form action={formAction} className="mt-3 flex flex-col gap-2">
          <p className="text-sm text-muted">
            {activeBookings > 0
              ? `This cancels ${activeBookings} active ${activeBookings === 1 ? "booking" : "bookings"} and refunds every paid one. Hikers see your reason.`
              : "No one has booked yet. Hikers will no longer see it."}
          </p>
          <label htmlFor="cancel-reason" className="sr-only">
            Reason
          </label>
          <textarea
            id="cancel-reason"
            name="reason"
            required
            maxLength={500}
            rows={2}
            placeholder="Typhoon signal no. 2 over Benguet."
            className={`${inputClass} h-auto py-2`}
          />
          <FormMessage error={state.error} message={state.message} />
          <div>
            <button type="submit" disabled={pending} className={buttonClass("danger", "sm")}>
              Cancel trip
            </button>
          </div>
        </form>
      </details>
    </Card>
  );
}
