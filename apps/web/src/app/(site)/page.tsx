import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, Check, X } from "lucide-react";
import { MEDICAL_RETENTION_DAYS } from "@akyatph/schemas";
import { HeroSlideshow } from "@/components/hero-slideshow";
import { getCatalog } from "@/lib/catalog";
import { DiscoverCatalog } from "./discover-catalog";

// The hero's rotating photos: the trail photos bundled in public/trails. The first one
// loads first, so keep the sea-of-clouds shot at the front.
const HERO_PHOTOS = [
  "/trails/mt-pulag-ambangeg.jpg",
  "/trails/mt-ulap.jpg",
  "/trails/mt-ugo-traverse.jpg",
  "/trails/mt-pulag-akiki.jpg",
];

// How booking here differs from joining through a Facebook group (design doc: the problem).
const COMPARE = [
  {
    topic: "Who runs the trip",
    us: "An operator AkyatPH verified: DOT accreditation, mayor's permit, and DTI or SEC registration",
    them: "Whoever posts in the group",
  },
  {
    topic: "Permit status",
    us: "Live on your booking, from LGU endorsement to cleared",
    them: "Ask the organizer and wait for updates",
  },
  {
    topic: "Your seat",
    us: "Held while you pay; the last seat can't be sold twice",
    them: "First GCash screenshot wins",
  },
  {
    topic: "If the permit is rejected",
    us: "The trip is cancelled and you're refunded in full",
    them: "Up to the organizer",
  },
  {
    topic: "Medical certificate",
    us: `Seen only by you and your operator, deleted ${MEDICAL_RETENTION_DAYS} days after the climb`,
    them: "Often sent over chat",
  },
];

export default function DiscoverPage() {
  return (
    <main className="flex flex-col pb-20">
      <section className="relative isolate overflow-hidden bg-primary pt-10 pb-20 text-white md:pt-24 md:pb-28">
        <HeroSlideshow photos={HERO_PHOTOS} />
        <div className="mx-auto w-full max-w-6xl px-4 md:px-8">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold tracking-[0.06em] uppercase backdrop-blur">
            <BadgeCheck className="size-3.5" aria-hidden />
            Guided climbs by verified operators
          </p>
          <h1 className="mt-5 max-w-3xl text-4xl leading-[1.1] font-extrabold tracking-tight text-balance text-white md:text-6xl">
            Climb the Philippines with confidence.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-white/85 md:text-lg">
            Find a summit, book a seat with a verified operator, and follow your permit from LGU
            endorsement to cleared, all in one place.
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 md:px-8">
        <Suspense fallback={<CatalogSkeleton />}>
          <Catalog />
        </Suspense>

        <section className="grid gap-8 pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
          <div>
            <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">
              Why AkyatPH
            </p>
            <h2 className="mt-1 text-3xl font-bold tracking-tight text-balance">
              Book a climb without the group-chat guesswork
            </h2>
            <p className="mt-3 text-muted">
              Joining a climb usually means finding an organizer on Facebook, sending a GCash
              screenshot, and trusting that the permits and guides are sorted. Here, each of those
              is something you can check.
            </p>
          </div>

          {/* Phones: one card per topic. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {COMPARE.map((row) => (
              <li
                key={row.topic}
                className="rounded-card border border-line bg-surface-elevated p-4"
              >
                <p className="text-xs font-bold tracking-[0.06em] text-muted uppercase">
                  {row.topic}
                </p>
                <p className="mt-2 flex gap-2 text-sm font-medium text-ink">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-label="AkyatPH:" />
                  {row.us}
                </p>
                <p className="mt-1.5 flex gap-2 text-sm text-muted">
                  <X className="mt-0.5 size-4 shrink-0" aria-label="Group-chat joiners:" />
                  {row.them}
                </p>
              </li>
            ))}
          </ul>

          {/* Wider screens: a side-by-side table. */}
          <div className="hidden overflow-hidden rounded-card border border-line bg-surface-elevated md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                AkyatPH compared with joining through a group chat
              </caption>
              <thead className="bg-surface text-xs tracking-[0.06em] text-muted uppercase">
                <tr>
                  <th scope="col" className="w-[26%] px-5 py-3 font-bold">
                    <span className="sr-only">Topic</span>
                  </th>
                  <th scope="col" className="px-5 py-3 font-bold text-primary">
                    AkyatPH
                  </th>
                  <th scope="col" className="px-5 py-3 font-bold">
                    Group-chat joiners
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {COMPARE.map((row) => (
                  <tr key={row.topic} className="align-top">
                    <th scope="row" className="px-5 py-4 font-semibold text-ink">
                      {row.topic}
                    </th>
                    <td className="px-5 py-4">
                      <span className="flex gap-2 font-medium text-ink">
                        <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                        {row.us}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="flex gap-2 text-muted">
                        <X className="mt-0.5 size-4 shrink-0" aria-hidden />
                        {row.them}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-20 flex flex-col items-start gap-6 rounded-sheet bg-primary p-8 text-white md:flex-row md:items-center md:justify-between md:p-12">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-[0.1em] text-primary-soft uppercase">
              For tour operators
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
              List your climbs on AkyatPH
            </h2>
            <p className="mt-2 text-white/80">
              Seats that can&apos;t be overbooked, a manifest that builds itself, and permits
              tracked per trip, from one dashboard.
            </p>
          </div>
          <Link
            href="/operator"
            className="press shrink-0 rounded-full bg-white px-6 py-3 font-semibold text-primary hover:bg-primary-soft"
          >
            Register your operator
          </Link>
        </section>
      </div>
    </main>
  );
}

async function Catalog() {
  const { trails, trips } = await getCatalog();
  return <DiscoverCatalog trails={trails} trips={trips} />;
}

function CatalogSkeleton() {
  return (
    <div aria-busy>
      <div className="relative z-10 -mt-10 h-40 skeleton rounded-sheet bg-surface-sunken md:-mt-12 md:h-32" />
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-80 skeleton rounded-card bg-surface-sunken" />
        ))}
      </div>
    </div>
  );
}
