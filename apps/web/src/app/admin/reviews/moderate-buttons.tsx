"use client";

import { useState, useTransition } from "react";
import { FormMessage, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../../operator/actions";
import { moderateReview } from "../actions";

export function ModerateButtons({ reviewId, hidden }: { reviewId: string; hidden: boolean }) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});
  const run = (hide: boolean) =>
    startTransition(async () => {
      const r = await moderateReview(reviewId, hide, reason);
      setResult(r);
      if (!r.error) setAsking(false);
    });

  if (hidden) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(false)}
          className={buttonClass("secondary", "sm")}
        >
          Show it again
        </button>
        <FormMessage error={result.error} />
      </div>
    );
  }
  if (!asking) {
    return (
      <button type="button" onClick={() => setAsking(true)} className={buttonClass("danger", "sm")}>
        Hide…
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run(true);
      }}
      className="flex w-full flex-col gap-2"
    >
      <label htmlFor={`hide-${reviewId}`} className="text-sm font-semibold text-body">
        Reason (kept in the audit log; the author and operator see it)
      </label>
      <input
        id={`hide-${reviewId}`}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        required
        maxLength={500}
        placeholder="Shares a guide's phone number"
        className={`${inputClass} h-10`}
      />
      <FormMessage error={result.error} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass("danger", "sm")}>
          Hide review
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className={buttonClass("ghost", "sm")}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
