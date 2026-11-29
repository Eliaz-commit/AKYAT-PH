import Link from "next/link";
import { Lock, Mountain } from "lucide-react";
import { SiteHeader } from "@/components/site-header";
import { getCatalog } from "@/lib/catalog";

// Hiker-facing pages. The operator and admin areas have their own sidebar layouts.
export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <SiteHeader />
      <div className="flex flex-1 flex-col">{children}</div>
      <SiteFooter />
    </>
  );
}

const footerLink = "inline-block py-1 text-muted transition-colors hover:text-primary";

async function SiteFooter() {
  // The cached catalog; the footer still renders if it can't be read.
  const trails = await getCatalog()
    .then((c) => c.trails.slice(0, 5))
    .catch(() => []);

  return (
    <footer className="border-t border-line bg-surface-elevated">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 text-sm sm:grid-cols-2 md:px-8 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="sm:col-span-2 lg:col-span-1">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-white">
              <Mountain className="size-[18px]" aria-hidden />
            </span>
            <span className="font-headline text-lg font-extrabold tracking-tight text-ink">
              AkyatPH
            </span>
          </Link>
          <p className="mt-3 max-w-xs text-muted">
            Guided climbs by verified operators in the Philippines, with permits tracked from LGU
            endorsement to cleared.
          </p>
        </div>

        {trails.length > 0 && (
          <nav aria-labelledby="footer-trails">
            <h2 id="footer-trails" className="text-xs font-bold tracking-[0.08em] uppercase">
              Popular trails
            </h2>
            <ul className="mt-3">
              {trails.map((t) => (
                <li key={t.slug}>
                  <Link href={`/trails/${t.slug}`} className={footerLink}>
                    {t.name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}

        <nav aria-labelledby="footer-hikers">
          <h2 id="footer-hikers" className="text-xs font-bold tracking-[0.08em] uppercase">
            For hikers
          </h2>
          <ul className="mt-3">
            <li>
              <Link href="/" className={footerLink}>
                Discover trails
              </Link>
            </li>
            <li>
              <Link href="/bookings" className={footerLink}>
                My bookings
              </Link>
            </li>
            <li>
              <Link href="/account" className={footerLink}>
                My account
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-labelledby="footer-operators">
          <h2 id="footer-operators" className="text-xs font-bold tracking-[0.08em] uppercase">
            For operators
          </h2>
          <ul className="mt-3">
            <li>
              <Link href="/operator/join" className={footerLink}>
                List your climbs
              </Link>
            </li>
            <li>
              <Link href="/operator" className={footerLink}>
                Operator portal
              </Link>
            </li>
          </ul>
        </nav>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-muted sm:flex-row sm:items-center sm:justify-between md:px-8">
          <p className="flex items-center gap-1.5">
            <Lock className="size-3.5 shrink-0" aria-hidden />
            Your details are handled under the Data Privacy Act (RA 10173).
          </p>
          <Link href="/privacy" className="font-semibold text-primary hover:underline">
            Privacy notice
          </Link>
        </div>
      </div>
    </footer>
  );
}
