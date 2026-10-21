import type { Metadata } from "next";
import { Suspense } from "react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Pill, Skeleton } from "@/components/dashboard/ui";
import { RatingSummary, Stars, averageRating } from "@/components/stars";
import { formatDate } from "@/lib/format";
import { requireOperator } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";
import { ReplyForm } from "./reply-form";

export const metadata: Metadata = { title: "Reviews" };

export default function OperatorReviewsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Reviews" }]}
        title="Reviews"
        description="What hikers said after your trips. Replies show publicly under each review."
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
  const { operator } = await requireOperator("/operator/reviews");
  const supabase = await createClient();
  const { data: reviews } = await supabase
    .from("reviews")
    .select(
      "id, rating, body, author_name, operator_reply, hidden_at, hidden_reason, created_at, expeditions (title, start_date), trails (name)",
    )
    .eq("operator_id", operator.id)
    .order("created_at", { ascending: false });

  if (!reviews?.length) {
    return (
      <EmptyState title="No reviews yet">
        Hikers can review a trip once it&apos;s over. They&apos;re asked the day after.
      </EmptyState>
    );
  }

  // Hidden reviews don't count toward the public rating.
  const visible = reviews.filter((r) => !r.hidden_at).map((r) => r.rating);
  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-wrap items-center gap-4 p-5">
        <p className="font-headline text-4xl font-extrabold text-ink">
          {averageRating(visible)?.toFixed(1) ?? "—"}
        </p>
        <div>
          <Stars rating={averageRating(visible) ?? 0} size="md" />
          <RatingSummary rating={averageRating(visible)} count={visible.length} className="mt-1" />
        </div>
      </Card>
      <ul className="flex flex-col gap-3">
        {reviews.map((r) => (
          <li key={r.id}>
            <Card className="flex flex-col gap-2 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Stars rating={r.rating} />
                <span className="text-xs text-muted">{formatDate(r.created_at.slice(0, 10))}</span>
              </div>
              {r.hidden_at && (
                <p className="flex flex-wrap items-center gap-2 text-sm text-danger">
                  <Pill tone="danger">Hidden</Pill>
                  AkyatPH hid this review from the public: {r.hidden_reason}
                </p>
              )}
              {r.body && <p className="text-body">{r.body}</p>}
              <p className="text-sm text-muted">
                <span className="font-semibold text-ink">{r.author_name}</span>
                {r.expeditions
                  ? ` · ${r.expeditions.title}, ${formatDate(r.expeditions.start_date)}`
                  : ""}
                {r.trails ? ` · ${r.trails.name}` : ""}
              </p>
              {r.operator_reply && (
                <div className="rounded-xl bg-surface p-3 text-sm">
                  <p className="font-semibold text-ink">Your reply</p>
                  <p className="mt-0.5 text-body">{r.operator_reply}</p>
                </div>
              )}
              <div>
                <ReplyForm reviewId={r.id} reply={r.operator_reply} />
              </div>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
