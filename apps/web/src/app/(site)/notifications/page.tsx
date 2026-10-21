import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { NotificationList } from "@/components/notification-list";
import { requireUser } from "@/lib/auth";
import { getNotifications } from "@/lib/notifications";
import { MarkAllRead } from "./notification-controls";

export const metadata: Metadata = { title: "Notifications" };

export default function NotificationsPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 md:px-8">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-card bg-surface-sunken" />}>
        <Notifications />
      </Suspense>
    </main>
  );
}

async function Notifications() {
  const user = await requireUser("/notifications");
  const notifications = await getNotifications(user.id);
  const unread = notifications.filter((n) => !n.read_at).length;
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Notifications</h1>
          <p className="mt-1 text-muted">
            {unread ? `${unread} unread` : "You're all caught up."}{" "}
            <Link href="/account" className="font-semibold text-primary hover:underline">
              Email settings
            </Link>
          </p>
        </div>
        {unread > 0 && <MarkAllRead />}
      </div>
      <div className="mt-6">
        <NotificationList notifications={notifications} now={new Date()} />
      </div>
    </>
  );
}
