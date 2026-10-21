import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, Pill, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { TrailPhoto } from "@/components/trail-photo";
import { requireAdmin } from "@/lib/auth";
import { place } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Trails" };

export default function AdminTrailsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/admin", label: "Admin" }, { label: "Trails" }]}
        title="Trails"
        description="The catalog hikers browse and operators set up trips on. Every change is logged."
        actions={
          <Link href="/admin/trails/new" className={buttonClass("primary")}>
            <Plus className="size-4" aria-hidden />
            New trail
          </Link>
        }
      />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-96" />}>
          <TrailList />
        </Suspense>
      </PageBody>
    </>
  );
}

const STATUS = { open: "success", restricted: "warning", closed: "danger" } as const;

async function TrailList() {
  await requireAdmin("/admin/trails");
  const supabase = await createClient();
  const { data: trails } = await supabase
    .from("trails")
    .select(
      "id, slug, name, province, municipality, masl, difficulty, status, is_published, photo_path",
    )
    .order("name");

  return (
    <Card>
      <ul className="divide-y divide-line">
        {(trails ?? []).map((t) => (
          <li key={t.id}>
            <Link
              href={`/admin/trails/${t.id}`}
              className="flex items-center gap-4 px-5 py-3 hover:bg-surface"
            >
              <TrailPhoto trail={t} alt="" sizes="80px" className="h-14 w-20 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold text-ink">{t.name}</p>
                <p className="truncate text-sm text-muted">
                  {place(t)} · {t.masl.toLocaleString("en-PH")} MASL
                </p>
              </div>
              <div className="hidden items-center gap-2 sm:flex">
                <DifficultyBadge level={t.difficulty} />
                <Pill tone={STATUS[t.status]}>{t.status}</Pill>
                {!t.is_published && <Pill tone="neutral">Hidden</Pill>}
              </div>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
