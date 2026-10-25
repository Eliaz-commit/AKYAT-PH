"use client";

import Link from "next/link";
import { useTransition } from "react";
import { RotateCw } from "lucide-react";

/**
 * What error.tsx files show when a page fails to load. Server errors reach the browser
 * without their message in production, only a digest that matches the server logs, so
 * that's what the page shows for a bug report.
 */
export function ErrorPanel({
  error,
  retry,
  homeHref = "/",
  homeLabel = "Back to Discover",
}: {
  error: unknown;
  retry: () => void;
  homeHref?: string;
  homeLabel?: string;
}) {
  const [pending, startTransition] = useTransition();
  const digest =
    typeof error === "object" && error !== null && "digest" in error ? String(error.digest) : null;

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">
        Trail washed out
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">This page didn&apos;t load</h1>
      <p className="mt-2 text-muted">
        Something went wrong on our side or with your connection. Your bookings and payments are
        safe. Try again in a moment.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button
          type="button"
          onClick={() => startTransition(retry)}
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          <RotateCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden />
          {pending ? "Trying…" : "Try again"}
        </button>
        <Link
          href={homeHref}
          className="rounded-full border-[1.5px] border-line-strong bg-surface-elevated px-5 py-2.5 font-semibold text-body hover:bg-surface-sunken"
        >
          {homeLabel}
        </Link>
      </div>
      {digest && <p className="mt-8 text-xs text-muted">Error code: {digest}</p>}
    </main>
  );
}
