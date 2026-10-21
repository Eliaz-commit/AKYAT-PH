"use client";

import { useActionState, useState, useSyncExternalStore, useTransition } from "react";
import { Check, Copy, X } from "lucide-react";
import type { Enums } from "@akyatph/db";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../actions";
import { changeRole, inviteMember, removeMember, revokeInvite, type InviteState } from "./actions";

type Role = Enums<"operator_member_role">;

const invitePath = (token: string) => `/operator/invite/${token}`;

const noSubscription = () => () => {};

/** This site's origin in the browser; empty while rendering on the server. */
function useOrigin() {
  return useSyncExternalStore(
    noSubscription,
    () => window.location.origin,
    () => "",
  );
}

/** The full link, readable in a box (clipboard access needs https or localhost). */
function CopyLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  const link = `${useOrigin()}${invitePath(token)}`;
  return (
    <div className="flex gap-2">
      <label className="sr-only" htmlFor={`invite-${token}`}>
        Invite link
      </label>
      <input
        id={`invite-${token}`}
        readOnly
        value={link}
        onFocus={(e) => e.currentTarget.select()}
        className={`${inputClass} h-9 font-mono text-xs`}
      />
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(link);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            document.getElementById(`invite-${token}`)?.focus();
          }
        }}
        className={`${buttonClass("secondary", "sm")} shrink-0`}
      >
        {copied ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
        {copied ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function InviteForm() {
  const [state, formAction, pending] = useActionState<InviteState, FormData>(inviteMember, {});
  const e = state.fieldErrors ?? {};
  return (
    <div className="flex flex-col gap-5">
      {/* Keyed by the last invite so the fields clear once a link is made. */}
      <form key={state.token} action={formAction} className="flex flex-col gap-4">
        <Field
          label="Their email"
          name="email"
          errors={e.email}
          hint="They sign in to AkyatPH with this address to join."
        >
          <input
            {...fieldInput("email", e.email, true)}
            type="email"
            required
            autoComplete="off"
            placeholder="dispatch@summittrails.ph"
            className={inputClass}
          />
        </Field>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1.5 text-sm font-semibold text-body">Role</legend>
          <RoleOption
            value="staff"
            title="Staff"
            detail="Runs trips: permits, medical checks, check-in, guides."
            defaultChecked
          />
          <RoleOption
            value="owner"
            title="Owner"
            detail="Also sets up trips and prices, cancels trips, and manages the team."
          />
        </fieldset>
        <FormMessage error={state.error} />
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? "Making the link…" : "Create invite link"}
        </button>
      </form>

      {state.token && state.email && (
        <div role="status" className="flex flex-col gap-2 rounded-xl bg-primary-soft/60 p-4">
          <p className="text-sm font-semibold text-primary">Invite ready for {state.email}</p>
          <p className="text-sm text-body">
            Send them this link by text, Messenger, or email. It works once, for 7 days, after they
            sign in with {state.email}.
          </p>
          <CopyLink token={state.token} />
        </div>
      )}
    </div>
  );
}

function RoleOption({
  value,
  title,
  detail,
  defaultChecked,
}: {
  value: Role;
  title: string;
  detail: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-3 has-checked:border-primary has-checked:bg-primary-soft/30">
      <input
        type="radio"
        name="role"
        value={value}
        defaultChecked={defaultChecked}
        className="mt-1 accent-primary"
      />
      <span>
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
    </label>
  );
}

export type PendingInvite = {
  id: string;
  email: string;
  role: Role;
  token: string;
  /** "Expires Oct 28" or "Expired", worked out on the server. */
  expiry: string;
  expired: boolean;
};

export function PendingInvites({ invites }: { invites: PendingInvite[] }) {
  return (
    <ul className="divide-y divide-line">
      {invites.map((invite) => (
        <PendingInviteRow key={invite.id} invite={invite} />
      ))}
    </ul>
  );
}

function PendingInviteRow({ invite }: { invite: PendingInvite }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <li className="flex flex-col gap-2 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink">{invite.email}</p>
          <p className={`text-xs ${invite.expired ? "font-semibold text-danger" : "text-muted"}`}>
            {invite.role === "owner" ? "Owner" : "Staff"} · {invite.expiry}
          </p>
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            startTransition(async () => setError((await revokeInvite(invite.id)).error))
          }
          className={buttonClass("ghost", "sm")}
        >
          <X className="size-4" aria-hidden />
          {invite.expired ? "Remove" : "Revoke"}
        </button>
      </div>
      {!invite.expired && <CopyLink token={invite.token} />}
      {error && <p className="text-xs text-danger">{error}</p>}
    </li>
  );
}

/** Role picker and remove/leave button on a member's row. */
export function MemberControls({
  userId,
  name,
  role,
  isSelf,
  viewerIsOwner,
  lastOwner,
}: {
  userId: string;
  name: string;
  role: Role;
  isSelf: boolean;
  viewerIsOwner: boolean;
  /** The only owner left: they can't step down or leave. */
  lastOwner: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string>();
  const run = (action: () => Promise<FormState>) =>
    startTransition(async () => setError((await action()).error));

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {viewerIsOwner ? (
          <>
            <label className="sr-only" htmlFor={`role-${userId}`}>
              Role for {name}
            </label>
            <select
              id={`role-${userId}`}
              value={role}
              disabled={pending || lastOwner}
              title={lastOwner ? "An operator needs at least one owner" : undefined}
              onChange={(e) => run(() => changeRole(userId, e.target.value as Role))}
              className={`${inputClass} h-9 w-28 text-sm`}
            >
              <option value="owner">Owner</option>
              <option value="staff">Staff</option>
            </select>
          </>
        ) : (
          <span className="rounded-full bg-surface-sunken px-2.5 py-1 text-xs font-bold text-muted uppercase">
            {role}
          </span>
        )}
        {(viewerIsOwner || isSelf) && !lastOwner && (
          <button
            type="button"
            disabled={pending}
            onClick={() => {
              const question = isSelf
                ? "Leave this team? You'll lose access to its trips and manifests."
                : `Remove ${name} from the team?`;
              if (window.confirm(question)) run(() => removeMember(userId));
            }}
            className={buttonClass(isSelf ? "secondary" : "danger", "sm")}
          >
            {isSelf ? "Leave" : "Remove"}
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
