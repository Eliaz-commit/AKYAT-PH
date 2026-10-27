"use client";

import { useState, useTransition } from "react";
import { FormMessage, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../../operator/actions";
import { moderateGroup, moderatePost } from "../actions";

/** Hide a post with a reason, or show it again. */
export function PostButtons({ postId, hidden }: { postId: string; hidden: boolean }) {
  return (
    <HideControl
      id={`post-${postId}`}
      hidden={hidden}
      noun="post"
      placeholder="Shares a guide's phone number"
      run={(hide, reason) => moderatePost(postId, hide, reason)}
    />
  );
}

/** Verify a club, and hide it with a reason or show it again. */
export function GroupButtons({
  groupId,
  verified,
  hidden,
}: {
  groupId: string;
  verified: boolean;
  hidden: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});
  return (
    <div className="flex flex-wrap items-start gap-2">
      <div className="flex flex-col gap-1">
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () =>
              setResult(await moderateGroup(groupId, !verified, hidden, "")),
            )
          }
          className={buttonClass(verified ? "secondary" : "primary", "sm")}
        >
          {verified ? "Remove verified" : "Verify club"}
        </button>
        <FormMessage error={result.error} />
      </div>
      <HideControl
        id={`group-${groupId}`}
        hidden={hidden}
        noun="club"
        placeholder="Fake club collecting payments"
        run={(hide, reason) => moderateGroup(groupId, verified, hide, reason)}
      />
    </div>
  );
}

function HideControl({
  id,
  hidden,
  noun,
  placeholder,
  run,
}: {
  id: string;
  hidden: boolean;
  noun: string;
  placeholder: string;
  run: (hide: boolean, reason: string) => Promise<FormState>;
}) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});
  const go = (hide: boolean) =>
    startTransition(async () => {
      const r = await run(hide, reason);
      setResult(r);
      if (!r.error) setAsking(false);
    });

  if (hidden) {
    return (
      <div className="flex flex-col gap-1">
        <button
          type="button"
          disabled={pending}
          onClick={() => go(false)}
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
        go(true);
      }}
      className="flex w-full flex-col gap-2"
    >
      <label htmlFor={`hide-${id}`} className="text-sm font-semibold text-body">
        Reason (kept in the audit log)
      </label>
      <input
        id={`hide-${id}`}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        required
        maxLength={500}
        placeholder={placeholder}
        className={`${inputClass} h-10`}
      />
      <FormMessage error={result.error} />
      <div className="flex gap-2">
        <button type="submit" disabled={pending} className={buttonClass("danger", "sm")}>
          Hide {noun}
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
