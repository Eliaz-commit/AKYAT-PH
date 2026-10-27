"use client";

import { useState, useTransition } from "react";
import { buttonClass } from "@/components/dashboard/ui";
import { markGroupReturned, type FormState } from "../../actions";

/** Checks the group out once everyone is back, or undoes a check-out made by mistake. */
export function ReturnButton({
  expeditionId,
  returned,
}: {
  expeditionId: string;
  returned: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const ok = window.confirm(
            returned
              ? "Undo the check-out? The group shows as still on the trail."
              : "Is everyone back? Check the group out only when every hiker is off the trail.",
          );
          if (ok)
            startTransition(async () =>
              setResult(await markGroupReturned(expeditionId, !returned)),
            );
        }}
        className={buttonClass(returned ? "ghost" : "primary", "sm")}
      >
        {returned ? "Undo" : "Everyone's back · Check out"}
      </button>
      {result.error && (
        <p role="alert" className="text-xs font-medium text-danger">
          {result.error}
        </p>
      )}
    </div>
  );
}
