import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { BadgeCheck, ClipboardCheck, HeartPulse, Lock, Ticket } from "lucide-react";
import { MEDICAL_RETENTION_DAYS } from "@akyatph/schemas";
import { getCatalog } from "@/lib/catalog";
import { DiscoverCatalog } from "./discover-catalog";

const PROMISES = [
  {
    icon: BadgeCheck,
    title: "Verified operators",
    text: "AkyatPH checks each operator's DOT accreditation, mayor's permit, and business registration before their trips go live.",
  },
  {
    icon: ClipboardCheck,
    title: "Permits you can follow",
    text: "Watch your trip's permit move from LGU endorsement to PAMB approval to an assigned guide, live on your booking.",
  },
  {
    icon: Ticket,
    title: "Seats that hold",
    text: "Your seats are held while you pay, and two hikers can never get the last seat. If the park rejects the permit, you're refunded in full.",
  },
  {
    icon: HeartPulse,
    title: "Medical files kept private",
    text: `Fit-to-climb certificates go only to you and your operator, and are deleted ${MEDICAL_RETENTION_DAYS} days after the climb.`,
  },
];

export default function DiscoverPage() {
  return (
    <main className="flex flex-col pb-20">
      <section className="relative isolate overflow-hidden bg-primary pt-16 pb-24 text-white md:pt-24 md:pb-28">
        <Image
          src="/trails/mt-pulag-ambangeg.jpg"
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover opacity-45"
        />
        <div
          className="absolute inset-0 -z-10 bg-gradient-to-b from-[#012d1d]/40 via-[#012d1d]/50 to-primary"
          aria-hidden
        />
        <div className="mx-auto w-full max-w-6xl px-4 md:px-8">
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold tracking-[0.06em] uppercase backdrop-blur">
            <BadgeCheck className="size-3.5" aria-hidden />
            Guided climbs by verified operators
          </p>
          <h1 className="mt-5 max-w-3xl text-4xl leading-[1.1] font-extrabold tracking-tight text-white md:text-6xl">
            Climb the Philippines with confidence.
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-white/85">
            Find a summit, book a seat with a verified operator, and follow your permit from LGU
            endorsement to cleared, all in one place.
          </p>
        </div>
      </section>

      <div className="mx-auto w-full max-w-6xl px-4 md:px-8">
        <Suspense fallback={<CatalogSkeleton />}>
          <Catalog />
        </Suspense>

        <section className="pt-20">
          <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">
            Why AkyatPH
          </p>
          <h2 className="mt-1 text-3xl font-bold tracking-tight">
            Book a climb without the group-chat guesswork
          </h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {PROMISES.map((p) => (
              <div
                key={p.title}
                className="rounded-card border border-line bg-surface-elevated p-5"
              >
                <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-primary">
                  <p.icon className="size-5" aria-hidden />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{p.title}</h3>
                <p className="mt-1 text-sm text-muted">{p.text}</p>
              </div>
            ))}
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
            className="shrink-0 rounded-full bg-white px-6 py-3 font-semibold text-primary transition-colors hover:bg-primary-soft"
          >
            Register your operator
          </Link>
        </section>

        <p className="mt-10 flex items-center gap-2 text-sm text-muted">
          <Lock className="size-4" aria-hidden />
          Your details are handled under the Data Privacy Act (RA 10173).{" "}
          <Link href="/privacy" className="font-semibold text-primary hover:underline">
            Read the privacy notice
          </Link>
        </p>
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
      <div className="relative z-10 -mt-10 h-40 animate-pulse rounded-sheet bg-surface-sunken md:-mt-12 md:h-32" />
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-80 animate-pulse rounded-card bg-surface-sunken" />
        ))}
      </div>
    </div>
  );
}
