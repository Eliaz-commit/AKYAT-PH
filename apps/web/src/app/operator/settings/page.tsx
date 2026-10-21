import type { Metadata } from "next";
import { Suspense } from "react";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { VerificationBadge } from "@/components/dashboard/verification-badge";
import { requireOperator } from "@/lib/operator";
import { DOCUMENTS } from "@/lib/operator-documents";
import { updateOperator } from "../actions";
import { OperatorForm } from "../operator-form";
import { DocumentUploads } from "./document-uploads";

export const metadata: Metadata = { title: "Settings" };

export default function SettingsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Settings" }]}
        title="Operator details"
        description="What hikers see on your trips, and the documents AkyatPH checks to verify you."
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
  const isOwner = role === "owner";
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <Card className="p-6 md:p-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-5">
          <VerificationBadge status={operator.verification_status} />
          {!isOwner && (
            <p className="text-sm text-muted">Only the owner can change these details.</p>
          )}
        </div>
        <OperatorForm
          action={updateOperator}
          defaults={operator}
          submitLabel="Save changes"
          readOnly={!isOwner}
        />
      </Card>

      {/* Documents are for the owner and AkyatPH's admins only. */}
      {isOwner && (
        <Card id="documents" className="scroll-mt-6 p-6 md:p-8">
          <h2 className="text-xl font-semibold">Registration documents</h2>
          <p className="mt-1 mb-5 text-sm text-muted">
            Upload a clear scan or photo of each. Only you and AkyatPH&apos;s admins can open them,
            and we check them before your trips can go live. PDF, JPG, or PNG, up to 10 MB.
          </p>
          <DocumentUploads
            operatorId={operator.id}
            canUpload={isOwner}
            uploaded={Object.fromEntries(
              DOCUMENTS.map((d) => [d.kind, Boolean(operator[d.column])]),
            )}
          />
        </Card>
      )}
    </div>
  );
}
