import type { Metadata } from "next";
import { Suspense } from "react";
import { BadgeCheck, Flag } from "lucide-react";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, EmptyState, Pill, Skeleton } from "@/components/dashboard/ui";
import { requireAdmin } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { supabaseUrl } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { GroupButtons, PostButtons } from "./moderation";

export const metadata: Metadata = { title: "Community" };

export default function AdminCommunityPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }, { label: "Community" }]}
        title="Community"
        description="Summit logs and hiking clubs from the app. Reported posts come first; three reports hide a post until you look at it. Hiding and verifying are logged."
      />
      <PageBody className="flex max-w-4xl flex-col gap-8">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Posts />
        </Suspense>
        <Suspense fallback={<Skeleton className="h-64" />}>
          <Clubs />
        </Suspense>
      </PageBody>
    </>
  );
}

function photoUrl(path: string) {
  return `${supabaseUrl()}/storage/v1/object/public/post-photos/${path
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}

async function Posts() {
  await requireAdmin("/admin/posts");
  const supabase = await createClient();
  const { data: posts } = await supabase
    .from("posts")
    .select(
      "id, author_name, body, photo_paths, verified, hidden_at, hidden_reason, created_at, trails (name), groups (name), post_reports (reason, created_at)",
    )
    .order("created_at", { ascending: false })
    .limit(150);

  // Reported and still showing first, then hidden ones, then the rest.
  const rank = (p: NonNullable<typeof posts>[number]) =>
    p.post_reports.length && !p.hidden_at ? 0 : p.hidden_at ? 1 : 2;
  const sorted = [...(posts ?? [])].sort((a, b) => rank(a) - rank(b));

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Summit logs</h2>
      {sorted.length === 0 ? (
        <EmptyState title="No posts yet" />
      ) : (
        <ul className="flex flex-col gap-3">
          {sorted.map((p) => (
            <li key={p.id}>
              <Card
                className={`flex flex-col gap-2 p-5 ${p.hidden_at ? "border-red-200" : p.post_reports.length ? "border-amber-border" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{p.author_name}</span>
                    {p.verified && (
                      <Pill tone="success">
                        <BadgeCheck className="size-3" aria-hidden /> Verified summit
                      </Pill>
                    )}
                    {p.hidden_at && <Pill tone="danger">Hidden</Pill>}
                    {p.post_reports.length > 0 && (
                      <Pill tone="warning">
                        <Flag className="size-3" aria-hidden /> {p.post_reports.length} reported
                      </Pill>
                    )}
                  </span>
                  <span className="text-xs text-muted">
                    {formatDate(p.created_at.slice(0, 10))}
                    {p.trails ? ` · ${p.trails.name}` : ""}
                    {p.groups ? ` · ${p.groups.name}` : ""}
                  </span>
                </div>
                <p className="whitespace-pre-line text-body">{p.body}</p>
                {p.photo_paths.length > 0 && (
                  <div className="flex gap-2">
                    {p.photo_paths.map((path) => (
                      // eslint-disable-next-line @next/next/no-img-element -- moderation thumbnails, not page content
                      <img
                        key={path}
                        src={photoUrl(path)}
                        alt=""
                        className="size-20 rounded-xl object-cover"
                      />
                    ))}
                  </div>
                )}
                {p.post_reports.length > 0 && (
                  <ul className="rounded-xl bg-amber-soft p-3 text-sm text-amber-text">
                    {p.post_reports.map((r) => (
                      <li key={r.created_at}>
                        “{r.reason}” · {formatDate(r.created_at.slice(0, 10))}
                      </li>
                    ))}
                  </ul>
                )}
                {p.hidden_at && <p className="text-sm text-danger">Hidden: {p.hidden_reason}</p>}
                <PostButtons postId={p.id} hidden={Boolean(p.hidden_at)} />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

async function Clubs() {
  await requireAdmin("/admin/posts");
  const supabase = await createClient();
  const { data: groups } = await supabase
    .from("groups")
    .select(
      "id, name, about, home_region, member_count, is_verified, hidden_at, hidden_reason, created_at",
    )
    .order("member_count", { ascending: false })
    .limit(100);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">Hiking clubs</h2>
      <p className="text-sm text-muted">
        Verify a club you know is real and well run: it gets a Verified badge in the app.
      </p>
      {!groups?.length ? (
        <EmptyState title="No clubs yet" />
      ) : (
        <ul className="flex flex-col gap-3">
          {groups.map((g) => (
            <li key={g.id}>
              <Card className={`flex flex-col gap-2 p-5 ${g.hidden_at ? "border-red-200" : ""}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">{g.name}</span>
                    {g.is_verified && <Pill tone="success">Verified</Pill>}
                    {g.hidden_at && <Pill tone="danger">Hidden</Pill>}
                  </span>
                  <span className="text-xs text-muted">
                    {[g.home_region, `${g.member_count} members`].filter(Boolean).join(" · ")}
                  </span>
                </div>
                {g.about && <p className="text-sm text-body">{g.about}</p>}
                {g.hidden_at && <p className="text-sm text-danger">Hidden: {g.hidden_reason}</p>}
                <GroupButtons
                  groupId={g.id}
                  verified={g.is_verified}
                  hidden={Boolean(g.hidden_at)}
                />
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
