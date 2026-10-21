import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { inputClass } from "@/components/dashboard/field";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { requireAdmin } from "@/lib/auth";
import { dateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Audit log" };

// What each logged action means, in plain words.
const ACTIONS: Record<string, string> = {
  "operator.verification": "Operator verification",
  "booking.cancelled": "Booking cancelled by an admin",
  "trail.created": "Trail created",
  "trail.updated": "Trail edited",
  "trail.deleted": "Trail deleted",
  "waypoint.created": "Stop added",
  "waypoint.updated": "Stop edited",
  "waypoint.deleted": "Stop removed",
  "medical_files.purged": "Medical files deleted after retention",
  "review.hidden": "Review hidden",
  "review.shown": "Review shown again",
};

export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }, { label: "Audit log" }]}
        title="Audit log"
        description="Every logged admin action and scheduled job, newest first. Nobody can edit or delete these entries."
      />
      <PageBody className="flex flex-col gap-5">
        <form className="flex max-w-md gap-2">
          <label htmlFor="audit-action" className="sr-only">
            Action
          </label>
          <select id="audit-action" name="action" className={inputClass}>
            <option value="">All actions</option>
            {Object.entries(ACTIONS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <button type="submit" className={buttonClass("secondary")}>
            Filter
          </button>
        </form>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Entries searchParams={searchParams} />
        </Suspense>
      </PageBody>
    </>
  );
}

async function Entries({ searchParams }: Pick<PageProps<"/admin/audit">, "searchParams">) {
  await requireAdmin("/admin/audit");
  const raw = (await searchParams).action;
  const action = Array.isArray(raw) ? raw[0] : raw;
  const supabase = await createClient();
  let query = supabase
    .from("audit_log")
    .select("id, actor_id, action, subject_table, subject_id, detail, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (action && action in ACTIONS) query = query.eq("action", action);
  const { data: entries } = await query;
  if (!entries?.length) return <EmptyState title="Nothing logged yet" />;

  // Admins can read every profile, so actors are named.
  const actorIds = [
    ...new Set(entries.map((e) => e.actor_id).filter((id): id is string => Boolean(id))),
  ];
  const { data: actors } = actorIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", actorIds)
    : { data: [] };
  const names = new Map((actors ?? []).map((a) => [a.id, a.full_name || "An admin"]));

  return (
    <Card>
      <ul className="divide-y divide-line">
        {entries.map((e) => (
          <li
            key={e.id}
            className="flex flex-col gap-1 px-5 py-3 sm:flex-row sm:items-start sm:gap-4"
          >
            <span className="w-40 shrink-0 text-xs text-muted">{dateTime(e.created_at)}</span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-ink">
                <span className="font-semibold">{ACTIONS[e.action] ?? e.action}</span>
                {" · "}
                <Subject table={e.subject_table} id={e.subject_id} />
              </p>
              <p className="truncate text-sm text-muted">{summarize(e.detail)}</p>
            </div>
            <span className="shrink-0 text-xs font-semibold text-body">
              {e.actor_id ? (names.get(e.actor_id) ?? "Someone") : "Scheduled job"}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Subject({ table, id }: { table: string; id: string | null }) {
  if (!id) return <span className="text-muted">{table}</span>;
  const links: Record<string, string> = {
    bookings: `/admin/bookings/${id}`,
    trails: `/admin/trails/${id}`,
    operators: "/admin/operators",
    reviews: "/admin/reviews",
  };
  const href = links[table] ?? null;
  const label =
    {
      bookings: "booking",
      trails: "trail",
      operators: "operator",
      waypoints: "stop",
      reviews: "review",
    }[table] ?? table;
  return href ? (
    <Link href={href} className="text-primary hover:underline">
      {label}
    </Link>
  ) : (
    <span className="text-muted">{label}</span>
  );
}

/** The useful parts of an entry's detail, without dumping raw JSON. */
function summarize(detail: unknown): string {
  if (!detail || typeof detail !== "object") return "";
  const d = detail as Record<string, unknown>;
  const parts = [
    typeof d.name === "string" ? d.name : null,
    typeof d.reference === "string" ? d.reference : null,
    typeof d.from === "string" && typeof d.to === "string" ? `${d.from} → ${d.to}` : null,
    Array.isArray(d.changed) ? `changed ${d.changed.join(", ")}` : null,
    typeof d.note === "string" ? `“${d.note}”` : null,
    typeof d.reason === "string" ? `“${d.reason}”` : null,
    typeof d.cleared === "number" ? `${d.cleared} cleared` : null,
  ];
  return parts.filter(Boolean).join(" · ");
}
