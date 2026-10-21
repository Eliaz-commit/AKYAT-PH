import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Card, Pill, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { requireOperator } from "@/lib/operator";
import { getTrailOptions } from "@/lib/operator-data";
import { saveExpedition } from "../../actions";
import { ExpeditionForm } from "../expedition-form";

export const metadata: Metadata = { title: "New expedition" };

export default function NewExpeditionPage() {
  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/operator", label: "Operator" },
          { href: "/operator/expeditions", label: "Expeditions" },
          { label: "New" },
        ]}
        title="Create new expedition"
        badges={<Pill tone="success">Draft</Pill>}
        description="Set the trail, dates, seats, and price. It stays a draft until you publish."
      />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-[720px]" />}>
          <NewExpedition />
        </Suspense>
      </PageBody>
    </>
  );
}

async function NewExpedition() {
  const { operator, role } = await requireOperator("/operator/expeditions/new");
  if (role !== "owner") {
    return (
      <Card className="max-w-xl p-6">
        <h2 className="text-lg font-semibold">Only owners set up trips</h2>
        <p className="mt-1 text-sm text-muted">
          Dates, seats, and prices are the owner&apos;s call. Ask an owner on your team to create
          this trip; you can run its permit and manifest once it exists.
        </p>
        <Link href="/operator/expeditions" className={`${buttonClass("secondary", "sm")} mt-4`}>
          Back to expeditions
        </Link>
      </Card>
    );
  }
  const trails = await getTrailOptions();
  return (
    <ExpeditionForm
      action={saveExpedition.bind(null, null)}
      trails={trails}
      editing={false}
      verified={operator.verification_status === "verified"}
      operatorName={operator.name}
    />
  );
}
