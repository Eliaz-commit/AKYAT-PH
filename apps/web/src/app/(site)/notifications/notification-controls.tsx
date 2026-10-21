"use client";

import { useState, useTransition } from "react";
import { CheckCheck } from "lucide-react";
import { buttonClass } from "@/components/dashboard/ui";
import { markAllRead, setEmailNotifications } from "./actions";

export function MarkAllRead() {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => startTransition(async () => void (await markAllRead()))}
      className={buttonClass("secondary", "sm")}
    >
      <CheckCheck className="size-4" aria-hidden />
      Mark all as read
    </button>
  );
}

export function EmailToggle({ on }: { on: boolean }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <div className="flex flex-col gap-1">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          defaultChecked={on}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.checked;
            startTransition(async () => setError((await setEmailNotifications(next)).error));
          }}
          className="mt-0.5 size-5 shrink-0 accent-primary"
        />
        <span>
          <span className="block font-semibold text-ink">Email me my notifications</span>
          <span className="text-sm text-muted">
            Booking confirmations, permit updates, cancellations, and replies. They always show here
            in AkyatPH too.
          </span>
        </span>
      </label>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
