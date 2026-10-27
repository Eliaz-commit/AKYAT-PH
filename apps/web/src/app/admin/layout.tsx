import Link from "next/link";
import { Suspense } from "react";
import { Brand, DashboardShell } from "@/components/dashboard/shell";
import { NavLinks } from "@/components/dashboard/nav-links";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <DashboardShell
      sidebar={
        <>
          <div className="p-4 lg:p-6">
            <Brand label="Admin" />
          </div>
          <Suspense fallback={null}>
            <AdminNav />
          </Suspense>
          <div className="mt-auto hidden flex-col gap-1 border-t border-line p-4 text-sm font-semibold lg:flex">
            <Link
              href="/notifications"
              className="rounded-xl px-3 py-2 text-body hover:bg-surface-sunken"
            >
              Notifications
            </Link>
            <Link
              href="/operator"
              className="rounded-xl px-3 py-2 text-body hover:bg-surface-sunken"
            >
              Operator portal
            </Link>
            <Link href="/" className="rounded-xl px-3 py-2 text-body hover:bg-surface-sunken">
              Hiker site
            </Link>
          </div>
        </>
      }
    >
      {children}
    </DashboardShell>
  );
}

async function AdminNav() {
  const user = await getCurrentUser();
  // Pages 404 for non-admins; the nav just stays empty for them.
  if (!user?.isAdmin) return null;
  const supabase = await createClient();
  const [{ count }, { count: toPay }, { count: reported }] = await Promise.all([
    supabase
      .from("operators")
      .select("id", { count: "exact", head: true })
      .eq("verification_status", "pending"),
    supabase.from("payouts").select("id", { count: "exact", head: true }).eq("status", "pending"),
    // Posts three reports hid, waiting for an admin.
    supabase
      .from("posts")
      .select("id", { count: "exact", head: true })
      .like("hidden_reason", "Hidden after reports%"),
  ]);
  return (
    <NavLinks
      items={[
        { href: "/admin/operators", label: "Operators", icon: "operators", badge: count ?? 0 },
        { href: "/admin/trails", label: "Trails", icon: "trails" },
        { href: "/admin/bookings", label: "Bookings", icon: "bookings" },
        { href: "/admin/payouts", label: "Payouts", icon: "payouts", badge: toPay ?? 0 },
        { href: "/admin/reviews", label: "Reviews", icon: "reviews" },
        { href: "/admin/posts", label: "Community", icon: "community", badge: reported ?? 0 },
        { href: "/admin/audit", label: "Audit log", icon: "audit" },
      ]}
    />
  );
}
