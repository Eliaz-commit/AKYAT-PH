import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, Skeleton } from "@/components/dashboard/ui";
import { requireAdmin } from "@/lib/auth";
import { saveTrail } from "../../actions";
import { EMPTY_TRAIL, TrailForm } from "../trail-form";

export const metadata: Metadata = { title: "New trail" };

export default function NewTrailPage() {
  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/admin", label: "Admin" },
          { href: "/admin/trails", label: "Trails" },
          { label: "New" },
        ]}
        title="New trail"
        description="Add the trail's facts. Once it's created you can add a photo and its stops."
      />
      <PageBody>
        <Card className="max-w-4xl p-6 md:p-8">
          <Suspense fallback={<Skeleton className="h-96" />}>
            <NewTrail />
          </Suspense>
        </Card>
      </PageBody>
    </>
  );
}

async function NewTrail() {
  await requireAdmin("/admin/trails/new");
  return <TrailForm action={saveTrail.bind(null, null)} defaults={EMPTY_TRAIL} creating />;
}
