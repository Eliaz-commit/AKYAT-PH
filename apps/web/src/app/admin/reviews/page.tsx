import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Pill, Skeleton } from "@/components/dashboard/ui";
import { Stars } from "@/components/stars";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { ModerateButtons } from "./moderate-buttons";

export const metadata: Metadata = { title: "Reviews" };

export default function AdminReviewsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }, { label: "Reviews" }]}
        title="Reviews"
        description="Hide a review that breaks the rules: personal details, abuse, or spam. Hiding is logged and the author and operator see why."
      />
      <PageBody className="max-w-4xl">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <ReviewList />
        </Suspense>
      </PageBody>
    </>
  );
}

async function ReviewList() {
  await requireAdmin("/admin/reviews");
  const supabase = await createClient();
  const { data: reviews } = await supabase
    .from("reviews")
    .select(
      "id, rating, body, author_name, operator_reply, hidden_at, hidden_reason, created_at, trails (name), operators (name)",
    )
    .order("created_at", { ascending: false })
    .limit(100);

  if (!reviews?.length) return <EmptyState title="No reviews yet" />;

  return (
    <ul className="flex flex-col gap-3">
      {reviews.map((r) => (
        <li key={r.id}>
          <Card className={`flex flex-col gap-2 p-5 ${r.hidden_at ? "border-red-200" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <Stars rating={r.rating} />
                {r.hidden_at && <Pill tone="danger">Hidden</Pill>}
              </span>
              <span className="text-xs text-muted">{formatDate(r.created_at.slice(0, 10))}</span>
            </div>
            {r.body && <p className="text-body">{r.body}</p>}
            <p className="text-sm text-muted">
              <span className="font-semibold text-ink">{r.author_name}</span>
              {r.trails ? ` · ${r.trails.name}` : ""}
              {r.operators ? ` · ${r.operators.name}` : ""}
            </p>
            {r.operator_reply && (
              <p className="rounded-xl bg-surface p-3 text-sm text-body">
                <span className="font-semibold text-ink">Reply: </span>
                {r.operator_reply}
              </p>
            )}
            {r.hidden_at && <p className="text-sm text-danger">Hidden: {r.hidden_reason}</p>}
            <div>
              <ModerateButtons reviewId={r.id} hidden={Boolean(r.hidden_at)} />
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
}
