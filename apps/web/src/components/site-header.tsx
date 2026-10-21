import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface-elevated">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 md:px-12">
        <Link href="/" className="font-headline text-lg font-extrabold tracking-tight text-primary">
          AkyatPH
        </Link>
        <nav className="flex items-center gap-6 text-sm font-semibold">
          <Link href="/" className="text-body hover:text-primary">
            Discover
          </Link>
          <Link href="/operator" className="hidden text-body hover:text-primary sm:inline">
            For operators
          </Link>
          <Suspense fallback={<span className="h-9 w-20" aria-hidden />}>
            <UserMenu />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}

async function UserMenu() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <Link
        href="/login"
        className="rounded-full bg-primary px-4 py-2 text-white transition-colors hover:bg-primary-hover"
      >
        Sign in
      </Link>
    );
  }
  return (
    <>
      {user.isAdmin && (
        <Link href="/admin/operators" className="text-body hover:text-primary">
          Admin
        </Link>
      )}
      <Link href="/account" className="text-body hover:text-primary">
        {user.fullName || "My account"}
      </Link>
    </>
  );
}
