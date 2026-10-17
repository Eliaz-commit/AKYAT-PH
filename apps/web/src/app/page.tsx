import { Suspense } from "react";
import { createPublicClient } from "@/lib/supabase/server";
import { TrailCard, type TrailSummary } from "@/components/trail-card";

export default function DiscoverPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 md:px-12">
      <h1 className="text-4xl leading-[44px] font-bold tracking-tight">Find your next climb</h1>
      <p className="mt-2 max-w-2xl text-lg text-muted">
        Guided trips by verified operators, with permits tracked from LGU endorsement to cleared.
      </p>
      <Suspense fallback={<TrailGridSkeleton />}>
        <TrailGrid />
      </Suspense>
    </main>
  );
}

async function TrailGrid() {
  const supabase = createPublicClient();
  const { data, error } = await supabase
    .from("trails")
    .select("id, slug, name, province, municipality, masl, difficulty, typical_days, summary")
    .eq("is_published", true)
    .order("masl", { ascending: false });

  if (error) {
    return (
      <p className="mt-8 rounded-card border border-line bg-surface-elevated p-5 text-muted">
        Trails couldn&apos;t load right now. Try again in a moment.
      </p>
    );
  }

  const trails = (data ?? []) as TrailSummary[];
  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {trails.map((trail) => (
        <TrailCard key={trail.id} trail={trail} />
      ))}
    </div>
  );
}

function TrailGridSkeleton() {
  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy>
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-48 animate-pulse rounded-card bg-surface-sunken" />
      ))}
    </div>
  );
}
