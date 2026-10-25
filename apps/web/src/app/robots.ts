import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/supabase/env";

// Search engines get the public pages: Discover, trail pages, and the privacy notice.
// Signed-in areas redirect to sign-in anyway, so crawling them only wastes requests.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/account",
        "/admin",
        "/auth/",
        "/book/",
        "/bookings",
        "/login",
        "/notifications",
        "/operator",
        "/reset-password",
      ],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
