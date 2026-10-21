"use client";

import { useState, useTransition } from "react";
import { FormMessage, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import { replyToReview, type FormState } from "../actions";

/** The team's public reply under a review. */
export function ReplyForm({ reviewId, reply }: { reviewId: string; reply: string | null }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(reply ?? "");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={buttonClass("secondary", "sm")}
      >
        {reply ? "Edit reply" : "Reply"}
      </button>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const r = await replyToReview(reviewId, text);
          setResult(r);
          if (!r.error) setOpen(false);
        });
      }}
      className="flex flex-col gap-2"
    >
      <label htmlFor={`reply-${reviewId}`} className="text-sm font-semibold text-body">
        Your reply (public, under the review)
      </label>
      <textarea
        id={`reply-${reviewId}`}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={3}
        maxLength={1000}
        placeholder="Salamat sa pag-akyat with us! …"
        className={`${inputClass} h-auto py-2`}
      />
      <FormMessage error={result.error} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass("primary", "sm")}>
          {pending ? "Saving…" : "Post reply"}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={buttonClass("ghost", "sm")}>
          Cancel
        </button>
      </div>
    </form>
  );
}
