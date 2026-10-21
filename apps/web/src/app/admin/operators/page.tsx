import type { Metadata } from "next";
import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import type { Enums } from "@akyatph/db";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Skeleton } from "@/components/dashboard/ui";
import { VerificationBadge } from "@/components/dashboard/verification-badge";
import { requireAdmin } from "@/lib/auth";
import { dateTime, formatDate, initials } from "@/lib/format";
import { DOCUMENTS } from "@/lib/operator-documents";
import { createClient } from "@/lib/supabase/server";
import { DecisionButtons } from "./decision-buttons";

export const metadata: Metadata = { title: "Operator verification" };

export default function AdminOperatorsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }, { label: "Operators" }]}
        title="Operator verification"
        description="Open each uploaded document and check its number with DOT, the LGU, and DTI or SEC before verifying. Verified operators can publish trips."
      />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <OperatorList />
        </Suspense>
      </PageBody>
    </>
  );
}

type Status = Enums<"operator_verification">;

const GROUPS: { status: Status; title: string }[] = [
  { status: "pending", title: "Waiting for review" },
  { status: "verified", title: "Verified" },
  { status: "suspended", title: "Suspended" },
  { status: "rejected", title: "Not approved" },
];

async function OperatorList() {
  await requireAdmin("/admin/operators");
  const supabase = await createClient();
  const [{ data: operators }, { data: audit }] = await Promise.all([
    supabase
      .from("operators")
      .select(
        "id, name, slug, contact_email, contact_phone, dot_accreditation_no, mayors_permit_no, business_registration_no, dot_accreditation_file, mayors_permit_file, business_registration_file, verification_status, verified_at, created_at",
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("audit_log")
      .select("subject_id, detail, created_at")
      .eq("subject_table", "operators")
      .eq("action", "operator.verification")
      .order("created_at", { ascending: false })
      .limit(200),
  ]);

  if (!operators?.length) return <EmptyState title="No operators have registered yet" />;

  // The newest decision per operator, so the reason for a rejection stays visible.
  const lastDecision = new Map<string, { note?: string; to?: string; at: string }>();
  for (const a of audit ?? []) {
    if (!a.subject_id || lastDecision.has(a.subject_id)) continue;
    const detail = (a.detail ?? {}) as { note?: string; to?: string };
    lastDecision.set(a.subject_id, { note: detail.note, to: detail.to, at: a.created_at });
  }

  return (
    <div className="flex flex-col gap-8">
      {GROUPS.map((group) => {
        const list = operators.filter((o) => o.verification_status === group.status);
        if (list.length === 0 && group.status !== "pending") return null;
        return (
          <section key={group.status}>
            <h2 className="mb-3 text-lg font-semibold">
              {group.title} <span className="font-normal text-muted">({list.length})</span>
            </h2>
            {list.length === 0 ? (
              <p className="text-sm text-muted">
                Nobody is waiting. New registrations show up here.
              </p>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {list.map((o) => {
                  const decision = lastDecision.get(o.id);
                  return (
                    <Card key={o.id} className="flex flex-col p-5">
                      <div className="flex items-start gap-3">
                        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary font-headline font-bold text-white">
                          {initials(o.name)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-ink">{o.name}</p>
                          <VerificationBadge status={o.verification_status} />
                        </div>
                        <p className="shrink-0 text-xs text-muted">
                          Registered {formatDate(o.created_at.slice(0, 10))}
                        </p>
                      </div>
                      <dl className="mt-4 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
                        <Detail label="DOT accreditation" value={o.dot_accreditation_no} />
                        <Detail label="Mayor's permit" value={o.mayors_permit_no} />
                        <Detail
                          label="DTI or SEC registration"
                          value={o.business_registration_no}
                        />
                        <Detail
                          label="Contact"
                          value={[o.contact_email, o.contact_phone].filter(Boolean).join(" · ")}
                        />
                      </dl>
                      <div className="mt-4">
                        <p className="text-[11px] font-bold tracking-[0.06em] text-muted uppercase">
                          Uploaded documents
                        </p>
                        <ul className="mt-1.5 flex flex-wrap gap-2">
                          {DOCUMENTS.map((d) =>
                            o[d.column] ? (
                              <li key={d.kind}>
                                <a
                                  href={`/admin/operators/${o.id}/documents/${d.kind}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary hover:underline"
                                >
                                  {d.label}
                                  <ExternalLink className="size-3" aria-hidden />
                                </a>
                              </li>
                            ) : (
                              <li
                                key={d.kind}
                                className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-danger"
                              >
                                {d.label}: not uploaded
                              </li>
                            ),
                          )}
                        </ul>
                      </div>
                      {decision && (decision.note || o.verified_at) && (
                        <p className="mt-3 rounded-lg bg-surface-sunken px-3 py-2 text-xs text-muted">
                          Last decision {dateTime(decision.at)}
                          {decision.note ? `: “${decision.note}”` : ""}
                        </p>
                      )}
                      <div className="mt-4 border-t border-line pt-4">
                        <DecisionButtons
                          operatorId={o.id}
                          name={o.name}
                          status={o.verification_status}
                        />
                      </div>
                    </Card>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-[11px] font-bold tracking-[0.06em] text-muted uppercase">{label}</dt>
      <dd className={`font-medium ${value ? "font-mono text-ink" : "text-danger"}`}>
        {value || "Missing"}
      </dd>
    </div>
  );
}
