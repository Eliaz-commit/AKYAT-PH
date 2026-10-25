import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Skeleton } from "@/components/dashboard/ui";
import { dateTime, initials } from "@/lib/format";
import { requireOperator } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";
import { AddGuideForm, GuideAppAccess, RemoveGuideButton } from "./guide-forms";

export const metadata: Metadata = { title: "Guides" };

export default function GuidesPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Guides" }]}
        title="Guides"
        description="Accredited local guides you assign to trips. A permit clears once a guide is assigned. Guides with app access see their trips' hiker lists in the AkyatPH app and check groups in."
      />
      <PageBody className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Suspense fallback={<Skeleton className="h-72" />}>
          <GuideList />
        </Suspense>
        <Card className="self-start p-5 md:p-6">
          <h2 className="text-lg font-semibold">Add a guide</h2>
          <p className="mt-1 mb-5 text-sm text-muted">
            Use their name as it appears on their accreditation.
          </p>
          <AddGuideForm />
        </Card>
      </PageBody>
    </>
  );
}

/** The operator's guides, with each one's app code only while it still works. */
async function getGuides(operatorId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("guides")
    .select(
      "id, full_name, accreditation_no, association, phone, user_id, app_code, app_code_expires_at",
    )
    .eq("operator_id", operatorId)
    .order("full_name");
  if (error) throw error;
  const now = Date.now();
  return data.map((g) => {
    const valid =
      g.app_code !== null &&
      g.app_code_expires_at !== null &&
      Date.parse(g.app_code_expires_at) > now;
    return {
      ...g,
      code: valid ? g.app_code : null,
      until: valid && g.app_code_expires_at ? dateTime(g.app_code_expires_at) : null,
    };
  });
}

async function GuideList() {
  const { operator } = await requireOperator("/operator/guides");
  const guides = await getGuides(operator.id);

  if (!guides.length) {
    return (
      <EmptyState title="No guides yet">
        Add the guides you work with. You&apos;ll pick one when clearing a permit.
      </EmptyState>
    );
  }

  return (
    <Card className="self-start">
      <ul className="divide-y divide-line">
        {guides.map((g) => {
          return (
            <li key={g.id} className="flex items-start gap-4 px-5 py-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary">
                {initials(g.full_name)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div>
                  <p className="font-semibold text-ink">{g.full_name}</p>
                  <p className="text-sm text-muted">
                    {[
                      g.accreditation_no && `Accreditation ${g.accreditation_no}`,
                      g.association,
                      g.phone,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "No details yet"}
                  </p>
                </div>
                <GuideAppAccess
                  guideId={g.id}
                  name={g.full_name}
                  linked={g.user_id !== null}
                  code={g.code}
                  until={g.until}
                />
              </div>
              <RemoveGuideButton guideId={g.id} name={g.full_name} />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
