"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../../actions";
import { acceptInvite } from "../../team/actions";

export function AcceptInviteButton({
  token,
  operatorName,
}: {
  token: string;
  operatorName: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    () => acceptInvite(token),
    {},
  );
  return (
    <form action={formAction} className="flex flex-col gap-3">
      <FormMessage error={state.error} />
      <div>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? "Joining…" : `Join ${operatorName}`}
        </button>
      </div>
    </form>
  );
}
