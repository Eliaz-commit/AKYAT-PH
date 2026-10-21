import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { UserRoundPlus } from "lucide-react";
import { PageBody } from "@/components/dashboard/shell";
import { Card, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { getOperatorContext } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";
import { switchAccount } from "../../team/actions";
import { AcceptInviteButton } from "./accept-invite-button";

export const metadata: Metadata = { title: "Join an operator" };

const ROLE_TEXT = {
  staff:
    "Staff run trips: they move permits, review medical certificates, check hikers in, and manage guides.",
  owner:
    "Owners do everything staff do, and also set up trips and prices, cancel trips, and manage the team.",
} as const;

export default function InvitePage({ params }: PageProps<"/operator/invite/[token]">) {
  return (
    <PageBody className="flex justify-center">
      <Suspense fallback={<Skeleton className="h-72 w-full max-w-lg" />}>
        <Invite params={params} />
      </Suspense>
    </PageBody>
  );
}

async function Invite({ params }: Pick<PageProps<"/operator/invite/[token]">, "params">) {
  const { token } = await params;
  const user = await requireUser(`/operator/invite/${token}`);
  const supabase = await createClient();
  const [{ data: rows }, current] = await Promise.all([
    supabase.rpc("preview_operator_invite", { p_token: token }),
    getOperatorContext(),
  ]);
  const invite = rows?.[0];
  const toDashboard = (
    <Link href="/operator" className={buttonClass("primary")}>
      Go to the dashboard
    </Link>
  );

  if (!invite || invite.status === "revoked") {
    return (
      <Panel title="This invite link doesn't work">
        It may have been replaced by a newer link. Ask the owner to send you a new one.
      </Panel>
    );
  }
  if (invite.status === "accepted") {
    const mine = current?.operator.name === invite.operator_name;
    return (
      <Panel
        title={mine ? `You're on ${invite.operator_name}'s team` : "This invite was already used"}
        action={mine ? toDashboard : undefined}
      >
        {mine
          ? "You already joined with this link."
          : "Each invite link works once. Ask the owner for a new one."}
      </Panel>
    );
  }
  if (invite.status === "expired") {
    return (
      <Panel title="This invite has expired">
        It ran out on {formatDate(invite.expires_at.slice(0, 10))}. Ask {invite.operator_name} for a
        new link.
      </Panel>
    );
  }
  if (current) {
    const same = current.operator.name === invite.operator_name;
    return (
      <Panel
        title={
          same
            ? `You're already on ${invite.operator_name}'s team`
            : `You're on ${current.operator.name}'s team`
        }
        action={toDashboard}
      >
        {same
          ? "Nothing to do here."
          : `An AkyatPH account works for one operator. To join ${invite.operator_name}, leave ${current.operator.name} from its Team page first, or open this link signed in with another account.`}
      </Panel>
    );
  }
  if ((user.email ?? "").toLowerCase() !== invite.email) {
    return (
      <Panel
        title={`This invite is for ${invite.email}`}
        action={
          <form action={switchAccount.bind(null, token)}>
            <button type="submit" className={buttonClass("primary")}>
              Sign in as {invite.email}
            </button>
          </form>
        }
      >
        You&apos;re signed in as {user.email}. Sign in with {invite.email} to join{" "}
        {invite.operator_name}.
      </Panel>
    );
  }

  return (
    <Panel
      title={`${invite.operator_name} invited you to join as ${invite.role}`}
      action={<AcceptInviteButton token={token} operatorName={invite.operator_name} />}
    >
      {ROLE_TEXT[invite.role]} The invite is good until {formatDate(invite.expires_at.slice(0, 10))}
      .
    </Panel>
  );
}

function Panel({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Card className="w-full max-w-lg p-6 md:p-8">
      <span className="flex size-12 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <UserRoundPlus className="size-6" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight">{title}</h1>
      <p className="mt-2 text-muted">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </Card>
  );
}
