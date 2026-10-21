import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExternalLink } from "lucide-react";
import type { WaypointKind } from "@akyatph/schemas";
import { ElevationProfile, parseProfile } from "@/components/elevation-profile";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Card, Pill, Skeleton, buttonClass } from "@/components/dashboard/ui";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { saveTrail } from "../../actions";
import { TrailForm } from "../trail-form";
import { PhotoUploader, WaypointsEditor } from "./trail-media";

export const metadata: Metadata = { title: "Edit trail" };

export default function EditTrailPage({ params }: PageProps<"/admin/trails/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="m-8 h-[640px]" />}>
      <EditTrail params={params} />
    </Suspense>
  );
}

async function EditTrail({ params }: Pick<PageProps<"/admin/trails/[id]">, "params">) {
  const { id } = await params;
  await requireAdmin(`/admin/trails/${id}`);
  const supabase = await createClient();
  const { data: t } = await supabase
    .from("trails")
    .select(
      `id, slug, name, mountain, region, province, municipality, masl, difficulty, trail_class, typical_days,
       hours_to_summit, summary, source_url, status, is_published, photo_path, elevation_profile,
       waypoints (kind, name, elevation_m, km_from_start, sort_order)`,
    )
    .eq("id", id)
    .order("sort_order", { referencedTable: "waypoints" })
    .maybeSingle();
  if (!t) notFound();
  const profile = parseProfile(t.elevation_profile);

  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/admin", label: "Admin" },
          { href: "/admin/trails", label: "Trails" },
          { label: t.name },
        ]}
        title={t.name}
        badges={
          t.is_published ? (
            <Pill tone="success">Published</Pill>
          ) : (
            <Pill tone="neutral">Hidden</Pill>
          )
        }
        actions={
          t.is_published ? (
            <Link href={`/trails/${t.slug}`} target="_blank" className={buttonClass("secondary")}>
              <ExternalLink className="size-4" aria-hidden />
              View on the site
            </Link>
          ) : undefined
        }
      />
      <PageBody className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card className="p-6 md:p-8">
            <TrailForm
              action={saveTrail.bind(null, t.id)}
              creating={false}
              defaults={{
                name: t.name,
                slug: t.slug,
                mountain: t.mountain,
                region: t.region,
                province: t.province,
                municipality: t.municipality ?? "",
                masl: String(t.masl),
                difficulty: String(t.difficulty),
                trailClass: t.trail_class ?? "",
                typicalDays: String(t.typical_days),
                hoursToSummit: t.hours_to_summit ?? "",
                summary: t.summary ?? "",
                sourceUrl: t.source_url ?? "",
                status: t.status,
                isPublished: t.is_published,
              }}
            />
          </Card>
          {profile.length > 0 && <ElevationProfile points={profile} stops={t.waypoints} />}
        </div>
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            <h2 className="mb-4 text-lg font-semibold">Photo</h2>
            <PhotoUploader trailId={t.id} slug={t.slug} photoPath={t.photo_path} name={t.name} />
          </Card>
          <Card className="p-5">
            <h2 className="text-lg font-semibold">Stops on the trail</h2>
            <p className="mt-1 mb-4 text-sm text-muted">
              From the jump-off to the summit. Heights and distances mark the elevation chart.
            </p>
            <WaypointsEditor
              trailId={t.id}
              waypoints={t.waypoints.map((w) => ({
                kind: w.kind as WaypointKind,
                name: w.name,
                elevationM: w.elevation_m,
                kmFromStart: w.km_from_start === null ? null : Number(w.km_from_start),
              }))}
            />
          </Card>
        </div>
      </PageBody>
    </>
  );
}
