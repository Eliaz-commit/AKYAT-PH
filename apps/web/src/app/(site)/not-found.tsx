import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-20 text-center">
      <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">Off the trail</p>
      <h1 className="mt-2 text-3xl font-bold tracking-tight">We couldn&apos;t find that page</h1>
      <p className="mt-2 text-muted">
        The trail or booking may have been taken down, or the link has a typo.
      </p>
      <Link
        href="/"
        className="mt-6 rounded-full bg-primary px-5 py-2.5 font-semibold text-white hover:bg-primary-hover"
      >
        Find a climb
      </Link>
    </main>
  );
}
