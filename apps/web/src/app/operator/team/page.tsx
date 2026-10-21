import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Skeleton } from "@/components/dashboard/ui";
import { formatDate, initials } from "@/lib/format";
import { requireOperator } from "@/lib/operator";
import { getPendingInvites, getTeam } from "@/lib/operator-data";
import { InviteForm, MemberControls, PendingInvites } from "./team-controls";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Team" }]}
        title="Team"
        description="Owners set up trips, prices, and the team. Staff run trips: permits, medical checks, check-in, and guides."
      />
      <PageBody className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Suspense fallback={<Skeleton className="h-72" />}>
          <Team />
        </Suspense>
      </PageBody>
    </>
  );
}

async function Team() {
  const { operator, user, role } = await requireOperator("/operator/team");
  const isOwner = role === "owner";
  const [members, invites] = await Promise.all([
    getTeam(operator.id),
    isOwner ? getPendingInvites(operator.id) : [],
  ]);
  const owners = members.filter((m) => m.role === "owner").length;

  return (
    <>
      <div className="flex min-w-0 flex-col gap-6">
        <Card>
          <div className="border-b border-line px-5 py-4">
            <h2 className="text-lg font-semibold">
              Members <span className="font-normal text-muted">({members.length})</span>
            </h2>
          </div>
          <ul className="divide-y divide-line">
            {members.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center gap-4 px-5 py-4">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
                  {initials(m.full_name || m.email)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">
                    {m.full_name || m.email}
                    {m.user_id === user.id && (
                      <span className="ml-2 text-sm font-normal text-muted">(you)</span>
                    )}
                  </p>
                  <p className="truncate text-sm text-muted">
                    {m.email} · joined {formatDate(m.joined_at.slice(0, 10))}
                  </p>
                </div>
                <MemberControls
                  userId={m.user_id}
                  name={m.full_name || m.email}
                  role={m.role}
                  isSelf={m.user_id === user.id}
                  viewerIsOwner={isOwner}
                  lastOwner={m.role === "owner" && owners === 1}
                />
              </li>
            ))}
          </ul>
        </Card>

        {isOwner && (
          <Card>
            <div className="border-b border-line px-5 py-4">
              <h2 className="text-lg font-semibold">
                Pending invites <span className="font-normal text-muted">({invites.length})</span>
              </h2>
            </div>
            {invites.length === 0 ? (
              <div className="p-5">
                <EmptyState title="No open invites">
                  Invite links you create wait here until they&apos;re used.
                </EmptyState>
              </div>
            ) : (
              <PendingInvites invites={invites} />
            )}
          </Card>
        )}
      </div>

      <Card className="self-start p-5 md:p-6">
        {isOwner ? (
          <>
            <h2 className="text-lg font-semibold">Invite someone</h2>
            <p className="mt-1 mb-5 text-sm text-muted">
              You get a link to send them. They join {operator.name} once they sign in with the
              email you enter here.
            </p>
            <InviteForm />
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">You&apos;re staff</h2>
            <p className="mt-2 text-sm text-muted">
              You can move permits, review medical certificates, check hikers in, and manage guides.
              Ask an owner to set up or change a trip, or to invite someone.
            </p>
          </>
        )}
      </Card>
    </>
  );
}
