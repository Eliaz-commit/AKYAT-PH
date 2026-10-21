import Link from "next/link";
import { Suspense } from "react";
import { Mountain } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { initials } from "@/lib/format";
import { getUnreadCount } from "@/lib/notifications";
import { NotificationBell } from "./notification-bell";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface-elevated">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 md:px-8">
        <Link
          href="/"
          className="flex items-center gap-2 font-headline text-lg font-extrabold tracking-tight text-primary"
        >
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-white">
            <Mountain className="size-4" aria-hidden />
          </span>
          AkyatPH
        </Link>
        <nav className="flex items-center gap-4 text-sm font-semibold md:gap-6">
          <Link href="/" className="hidden text-body hover:text-primary sm:inline">
            Discover
          </Link>
          <Link href="/operator" className="hidden text-body hover:text-primary md:inline">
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
  const unread = await getUnreadCount(user.id);
  return (
    <>
      <Link href="/bookings" className="text-body hover:text-primary">
        My bookings
      </Link>
      <NotificationBell key={unread} userId={user.id} count={unread} />
      {user.isAdmin && (
        <Link href="/admin" className="hidden text-body hover:text-primary sm:inline">
          Admin
        </Link>
      )}
      <Link
        href="/account"
        aria-label="My account"
        title={user.fullName || "My account"}
        className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary hover:bg-primary hover:text-white"
      >
        {initials(user.fullName || user.email || "?")}
      </Link>
    </>
  );
}
