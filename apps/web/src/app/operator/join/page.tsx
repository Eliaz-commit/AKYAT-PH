import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { requireUser } from "@/lib/auth";
import { getOperatorContext } from "@/lib/operator";
import { registerOperator } from "../actions";
import { OperatorForm } from "../operator-form";

export const metadata: Metadata = { title: "Register your operator" };

export default function JoinPage() {
  return (
    <>
      <PageHeader
        title="Run your climbs on AkyatPH"
        description="Register your tour operator. You can set up trips right away; they go live once we've checked your documents."
      />
      <PageBody className="flex flex-col gap-4">
        <p className="max-w-3xl rounded-card border border-line bg-surface-elevated px-4 py-3 text-sm text-muted">
          Joining an operator that&apos;s already on AkyatPH? Don&apos;t register here. Ask its
          owner to invite you from their Team page, then open the link they send.
        </p>
        <Card className="max-w-3xl p-6 md:p-8">
          <Suspense fallback={<Skeleton className="h-96" />}>
            <JoinForm />
          </Suspense>
        </Card>
      </PageBody>
    </>
  );
}

async function JoinForm() {
  const user = await requireUser("/operator/join");
  if (await getOperatorContext()) redirect("/operator");
  return (
    <OperatorForm
      action={registerOperator}
      defaults={{ contact_email: user.email }}
      submitLabel="Register operator"
    />
  );
}
