import type { MetadataRoute } from "next";
import { getCatalog } from "@/lib/catalog";
import { siteUrl } from "@/lib/supabase/env";

// Discover, every published trail, and the privacy notice. Reads the cached catalog, so
// new trails show up within a few minutes.
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const { trails } = await getCatalog();
  return [
    { url: base, changeFrequency: "daily", priority: 1 },
    ...trails.map((t) => ({
      url: `${base}/trails/${t.slug}`,
      changeFrequency: "daily" as const,
      priority: 0.8,
    })),
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.2 },
  ];
}
