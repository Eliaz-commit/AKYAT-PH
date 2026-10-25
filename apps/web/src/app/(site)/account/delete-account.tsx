"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { TriangleAlert } from "lucide-react";
import { FormMessage, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import { deleteAccount, type DeleteAccountState } from "./actions";

/** The word to type, as deleteAccount() checks it. */
const WORD = "DELETE";

/** A row of account_deletion_blockers(). */
export type DeletionBlocker = { reason: string; label: string; ref: string };

export function DeleteAccount({ blockers }: { blockers: DeletionBlocker[] }) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [state, formAction, pending] = useActionState<DeleteAccountState, FormData>(
    deleteAccount,
    {},
  );
  const confirmed = typed.trim().toUpperCase() === WORD;

  return (
    <section
      aria-labelledby="delete-account"
      className="rounded-card border border-red-200 bg-surface-elevated p-6"
    >
      <h2 id="delete-account" className="text-xl font-semibold">
        Delete account
      </h2>
      <p className="mt-1 text-sm text-muted">
        This erases your profile and emergency contact, your reviews, your plant finds and photos,
        and your notifications. Bookings you made stay on the operator&apos;s records for their
        accounts, without your name or your group&apos;s details. Medical certificates still on file
        are deleted within a day. You can&apos;t undo this.
      </p>

      {blockers.length > 0 ? (
        <div className="mt-4 rounded-lg bg-amber-soft p-4 text-sm text-amber-text">
          <p className="flex items-center gap-2 font-semibold">
            <TriangleAlert className="size-4 shrink-0" aria-hidden />
            Before you can delete your account:
          </p>
          <ul className="mt-2 flex list-disc flex-col gap-1 pl-6">
            {blockers.map((b) =>
              b.reason === "paid_booking" ? (
                <li key={b.ref}>
                  Cancel your booking for{" "}
                  <Link href={`/bookings/${b.ref}`} className="font-semibold underline">
                    {b.label}
                  </Link>
                  , or wait until the trip is over.
                </li>
              ) : (
                <li key={b.ref}>
                  Make a teammate an owner of{" "}
                  <Link href="/operator/team" className="font-semibold underline">
                    {b.label}
                  </Link>
                  , or ask AkyatPH to close it.
                </li>
              ),
            )}
          </ul>
        </div>
      ) : open ? (
        <form action={formAction} className="mt-4 flex flex-col gap-3">
          <label htmlFor="confirm-delete" className="text-sm font-semibold text-body">
            Type {WORD} to confirm
          </label>
          <input
            id="confirm-delete"
            name="confirm"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            className={`${inputClass} max-w-xs font-mono uppercase`}
          />
          <FormMessage error={state.error} />
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={!confirmed || pending}
              className="press inline-flex h-11 items-center justify-center gap-2 rounded-full bg-danger px-5 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {pending ? "Deleting…" : "Delete my account"}
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setTyped("");
              }}
              className={buttonClass("ghost")}
            >
              Keep my account
            </button>
          </div>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`${buttonClass("danger")} mt-4`}
        >
          Delete my account…
        </button>
      )}
    </section>
  );
}
