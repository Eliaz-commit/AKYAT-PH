import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { siteUrl } from "@/lib/supabase/env";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jakarta = Plus_Jakarta_Sans({ variable: "--font-plus-jakarta-sans", subsets: ["latin"] });

const description = "Find and book guided climbs in the Philippines, with permits tracked for you.";

export const metadata: Metadata = {
  // Makes share-image and canonical URLs absolute.
  metadataBase: new URL(siteUrl()),
  title: { default: "AkyatPH", template: "%s · AkyatPH" },
  description,
  applicationName: "AkyatPH",
  openGraph: {
    type: "website",
    siteName: "AkyatPH",
    locale: "en_PH",
    title: "AkyatPH",
    description,
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${jakarta.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
