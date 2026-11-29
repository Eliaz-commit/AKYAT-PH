/* Hallmark · pre-emit critique: P5 H5 E5 S5 R5 V5 */
/* Hallmark · genre: editorial · macrostructure: Split Studio · theme: Garden · enrichment: E8 Hero Photography · nav/footer: inherited · contrast/mobile: pass */

import Image from "next/image";
import type { Metadata } from "next";
import { Suspense } from "react";
import { BadgeCheck, FileCheck2, MapPin } from "lucide-react";
import { AuthForm } from "./auth-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 md:px-8 md:py-12">
      <div className="grid w-full min-w-0 overflow-hidden rounded-sheet bg-surface-elevated shadow-raised lg:grid-cols-[minmax(0,7fr)_minmax(24rem,5fr)]">
        <section
          className="relative min-h-72 overflow-hidden lg:min-h-[44rem]"
          aria-label="Mt. Pulag"
        >
          <Image
            src="/trails/mt-pulag-ambangeg.jpg"
            alt="Hikers overlooking the sea of clouds at sunrise on Mt. Pulag"
            fill
            preload
            sizes="(min-width: 64rem) 58vw, 100vw"
            className="object-cover object-center"
          />
          <div
            className="absolute inset-0 bg-linear-to-t from-ink/95 via-ink/35 to-ink/10"
            aria-hidden
          />

          <div className="relative flex min-h-72 flex-col justify-between p-5 text-white sm:p-8 lg:min-h-[44rem] lg:p-10">
            <p className="inline-flex w-fit items-center gap-2 rounded-full border border-white/20 bg-ink/45 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm">
              <MapPin className="size-3.5" aria-hidden />
              Mt. Pulag · Benguet
            </p>

            <div className="max-w-xl">
              <h2 className="max-w-lg min-w-0 text-3xl leading-tight font-extrabold tracking-tight text-balance text-white [overflow-wrap:anywhere] sm:text-4xl lg:text-5xl">
                Plan the climb. Keep every detail in view.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-6 text-white/85 sm:text-base">
                Book with verified operators and follow your permit from LGU endorsement to cleared,
                without leaving your account.
              </p>
              <ul className="mt-6 hidden gap-4 text-sm font-semibold text-white/90 sm:flex sm:flex-wrap">
                <li className="flex items-center gap-2">
                  <BadgeCheck className="size-4 text-primary-soft" aria-hidden />
                  Verified tour operators
                </li>
                <li className="flex items-center gap-2">
                  <FileCheck2 className="size-4 text-primary-soft" aria-hidden />
                  Permit progress in one place
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section
          className="flex min-w-0 items-center justify-center p-5 sm:p-8 lg:p-10"
          aria-label="Account access"
        >
          <Suspense fallback={<AuthSkeleton />}>
            <AuthForm />
          </Suspense>
        </section>
      </div>
    </main>
  );
}

function AuthSkeleton() {
  return (
    <div className="w-full max-w-md" aria-busy="true" aria-label="Loading account form">
      <div className="h-9 w-48 skeleton rounded-lg bg-surface-sunken" />
      <div className="mt-3 h-5 w-full max-w-72 skeleton rounded-lg bg-surface-sunken" />
      <div className="mt-8 h-12 w-full skeleton rounded-xl bg-surface-sunken" />
      <div className="mt-7 h-20 w-full skeleton rounded-xl bg-surface-sunken" />
      <div className="mt-4 h-20 w-full skeleton rounded-xl bg-surface-sunken" />
      <div className="mt-5 h-12 w-full skeleton rounded-xl bg-surface-sunken" />
    </div>
  );
}
