import type { Metadata } from "next";
import { Suspense } from "react";
import { MarkAllRead } from "@/app/(site)/notifications/notification-controls";
import { NotificationList } from "@/components/notification-list";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import { Skeleton } from "@/components/dashboard/ui";
import { getNotifications } from "@/lib/notifications";
import { requireOperator } from "@/lib/operator";

export const metadata: Metadata = { title: "Notifications" };

export default function OperatorNotificationsPage() {
  return (
    <>
      <PageHeader
        crumbs={[{ href: "/operator", label: "Operator" }, { label: "Notifications" }]}
        title="Notifications"
        description="Paid bookings, cancellations, certificates to review, reviews, and your team."
      />
      <PageBody className="max-w-4xl">
        <Suspense fallback={<Skeleton className="h-96" />}>
          <Notifications />
        </Suspense>
      </PageBody>
    </>
  );
}

async function Notifications() {
  const { user } = await requireOperator("/operator/notifications");
  const notifications = await getNotifications(user.id);
  const unread = notifications.some((n) => !n.read_at);
  return (
    <div className="flex flex-col gap-4">
      {unread && (
        <div>
          <MarkAllRead />
        </div>
      )}
      <NotificationList notifications={notifications} now={new Date()} />
    </div>
  );
}
