import Link from "next/link";
import { SiteHeader } from "@/components/site-header";

// Hiker-facing pages. The operator and admin areas have their own sidebar layouts.
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <footer className="border-t border-line bg-surface-elevated">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted md:flex-row md:items-center md:justify-between md:px-8">
          <p>
            <span className="font-headline font-bold text-primary">AkyatPH</span> · Guided climbs by
            verified operators in the Philippines
          </p>
          <nav className="flex flex-wrap gap-x-5 gap-y-2 font-semibold">
            <Link href="/" className="hover:text-primary">
              Discover
            </Link>
            <Link href="/bookings" className="hover:text-primary">
              My bookings
            </Link>
            <Link href="/operator" className="hover:text-primary">
              For operators
            </Link>
            <Link href="/privacy" className="hover:text-primary">
              Privacy notice
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
