import Link from "next/link";
import { Suspense } from "react";
import { LogOut, Plus, ShieldCheck } from "lucide-react";
import { manilaToday } from "@akyatph/schemas";
import { signOut } from "@/app/(site)/login/actions";
import { Brand, DashboardShell } from "@/components/dashboard/shell";
import { NavLinks, type NavItem } from "@/components/dashboard/nav-links";
import { PENDING_STAGES } from "@/components/dashboard/permit";
import { buttonClass, Skeleton } from "@/components/dashboard/ui";
import { VerificationBadge } from "@/components/dashboard/verification-badge";
import { initials } from "@/lib/format";
import { getUnreadCount } from "@/lib/notifications";
import { getOperatorContext } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";

export default function OperatorLayout({ children }: LayoutProps<"/operator">) {
  return (
    <DashboardShell
      sidebar={
        <Suspense fallback={<SidebarSkeleton />}>
          <OperatorSidebar />
        </Suspense>
      }
    >
      {children}
    </DashboardShell>
  );
}

async function OperatorSidebar() {
  const ctx = await getOperatorContext();

  // Not on a team yet: the join page shows, with nothing to navigate to.
  if (!ctx) {
    return (
      <div className="flex items-center justify-between gap-4 p-4 lg:flex-col lg:items-start lg:p-6">
        <Brand label="Operator portal" />
        <Link href="/" className="text-sm font-semibold text-muted hover:text-primary">
          ← Back to AkyatPH
        </Link>
      </div>
    );
  }

  const { operator, user, role } = ctx;
  const supabase = await createClient();
  const unread = await getUnreadCount(user.id);
  const { count: permitsToMove } = await supabase
    .from("expeditions")
    .select("id, permits!inner(stage)", { count: "exact", head: true })
    .eq("operator_id", operator.id)
    .eq("status", "published")
    .gte("end_date", manilaToday())
    .in("permits.stage", PENDING_STAGES);

  // Owners set up trips and see payouts; staff run trips.
  const isOwner = role === "owner";
  const items: NavItem[] = [
    { href: "/operator", label: "Overview", icon: "overview", exact: true },
    { href: "/operator/expeditions", label: "Expeditions", icon: "expeditions" },
    { href: "/operator/permits", label: "Permits", icon: "permits", badge: permitsToMove ?? 0 },
    { href: "/operator/guides", label: "Guides", icon: "guides" },
    { href: "/operator/reviews", label: "Reviews", icon: "reviews" },
    { href: "/operator/analytics", label: "Analytics", icon: "analytics" },
    ...(isOwner ? [{ href: "/operator/payouts", label: "Payouts", icon: "payouts" } as const] : []),
    { href: "/operator/team", label: "Team", icon: "team" },
    {
      href: "/operator/notifications",
      label: "Notifications",
      icon: "notifications",
      badge: unread,
    },
    { href: "/operator/settings", label: "Settings", icon: "settings" },
  ];

  return (
    <>
      <div className="flex items-center justify-between gap-4 p-4 lg:block lg:p-6">
        <Brand label="Operator portal" />
        {isOwner && (
          <Link
            href="/operator/expeditions/new"
            className={`${buttonClass("primary", "sm")} lg:hidden`}
          >
            <Plus className="size-4" aria-hidden />
            New
          </Link>
        )}
      </div>

      <div className="hidden px-4 lg:block">
        <div className="flex items-center gap-3 rounded-card border border-line bg-surface p-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary font-headline font-bold text-white">
            {initials(operator.name)}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-ink">{operator.name}</p>
            <VerificationBadge status={operator.verification_status} />
          </div>
        </div>
        {isOwner ? (
          <Link
            href="/operator/expeditions/new"
            className={`${buttonClass("primary")} mt-4 mb-6 w-full`}
          >
            <Plus className="size-4" aria-hidden />
            New Expedition
          </Link>
        ) : (
          <div className="mb-6" />
        )}
      </div>

      <NavLinks items={items} />

      <div className="mt-auto hidden flex-col gap-1 border-t border-line p-4 lg:flex">
        {user.isAdmin && (
          <Link
            href="/admin/operators"
            className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-body hover:bg-surface-sunken"
          >
            <ShieldCheck className="size-4" aria-hidden />
            Admin
          </Link>
        )}
        <div className="flex items-center gap-3 px-3 py-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
            {initials(user.fullName || user.email || "?")}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{user.fullName || user.email}</p>
            <p className="text-xs text-muted capitalize">{role}</p>
          </div>
          <form action={signOut}>
            <button
              type="submit"
              className="rounded-lg p-2 text-muted hover:bg-surface-sunken hover:text-body"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="size-4" aria-hidden />
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

function SidebarSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4 lg:p-6">
      <Brand label="Operator portal" />
      <Skeleton className="hidden h-16 lg:block" />
      <Skeleton className="hidden h-11 lg:block" />
    </div>
  );
}
