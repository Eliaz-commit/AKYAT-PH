import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { VerificationBadge } from "@/components/dashboard/verification-badge";
import { requireOperator } from "@/lib/operator";
import { updateOperator } from "../actions";
import { OperatorForm } from "../operator-form";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Settings" }]}
        title="Operator details"
        description="What hikers see on your trips, and the documents AkyatPH verified."
      />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-96 max-w-3xl" />}>
          <Settings />
        </Suspense>
      </PageBody>
    </>
  );
}

async function Settings() {
  const { operator, role } = await requireOperator("/operator/settings");
  return (
    <Card className="max-w-3xl p-6 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
        <VerificationBadge status={operator.verification_status} />
        {role !== "owner" && (
          <p className="text-sm text-muted">Only the owner can change these details.</p>
        )}
      </div>
      <OperatorForm
        action={updateOperator}
        defaults={operator}
        submitLabel="Save changes"
        readOnly={role !== "owner"}
      />
    </Card>
  );
}
