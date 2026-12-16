import {
  BadgeCheck,
  Ban,
  CalendarCheck,
  CircleCheck,
  ClipboardCheck,
  Flag,
  Heart,
  Hourglass,
  MessageCircle,
  MessageSquareReply,
  Mountain,
  OctagonAlert,
  Star,
  Stethoscope,
  Store,
  Ticket,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { NotificationKind } from "@akyatph/schemas";
import { timeAgo } from "@/lib/format";
import type { NotificationRow } from "@/lib/notifications";

const KIND: Record<NotificationKind, { icon: LucideIcon; tone: string }> = {
  booking_confirmed: { icon: CalendarCheck, tone: "bg-primary-soft text-primary" },
  booking_expired: { icon: Hourglass, tone: "bg-amber-soft text-amber-text" },
  booking_cancelled: { icon: Ban, tone: "bg-red-50 text-danger" },
  permit_updated: { icon: ClipboardCheck, tone: "bg-primary-soft text-primary" },
  clearance_reviewed: { icon: Stethoscope, tone: "bg-primary-soft text-primary" },
  trip_completed: { icon: Star, tone: "bg-amber-soft text-amber-text" },
  review_replied: { icon: MessageSquareReply, tone: "bg-sky-50 text-sky-800" },
  booking_paid: { icon: Ticket, tone: "bg-primary-soft text-primary" },
  booking_cancelled_by_hiker: { icon: Ban, tone: "bg-red-50 text-danger" },
  clearance_submitted: { icon: Stethoscope, tone: "bg-amber-soft text-amber-text" },
  review_posted: { icon: Star, tone: "bg-amber-soft text-amber-text" },
  member_joined: { icon: UserPlus, tone: "bg-sky-50 text-sky-800" },
  operator_verification: { icon: BadgeCheck, tone: "bg-primary-soft text-primary" },
  operator_registered: { icon: Store, tone: "bg-sky-50 text-sky-800" },
  payout_paid: { icon: Wallet, tone: "bg-primary-soft text-primary" },
  guide_assigned: { icon: Mountain, tone: "bg-primary-soft text-primary" },
  new_follower: { icon: Heart, tone: "bg-orange-50 text-terracotta" },
  post_comment: { icon: MessageCircle, tone: "bg-sky-50 text-sky-800" },
  group_request: { icon: UserPlus, tone: "bg-amber-soft text-amber-text" },
  group_approved: { icon: Users, tone: "bg-primary-soft text-primary" },
  post_reported: { icon: Flag, tone: "bg-red-50 text-danger" },
  trip_overdue: { icon: OctagonAlert, tone: "bg-red-50 text-danger" },
  trip_returned: { icon: CircleCheck, tone: "bg-primary-soft text-primary" },
  payment_refunded: { icon: Wallet, tone: "bg-amber-soft text-amber-text" },
  refund_failed: { icon: OctagonAlert, tone: "bg-red-50 text-danger" },
};

/** The user's notifications, newest first. Each opens through /notifications/<id>/open, which marks it read. */
export function NotificationList({
  notifications,
  now,
}: {
  notifications: NotificationRow[];
  now: Date;
}) {
  if (notifications.length === 0) {
    return (
      <div className="rounded-card border border-dashed border-line-strong px-6 py-12 text-center">
        <p className="font-semibold text-ink">Nothing yet</p>
        <p className="mt-1 text-sm text-muted">
          Booking confirmations, permit updates, and messages about your trips show up here.
        </p>
      </div>
    );
  }
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-surface-elevated">
      {notifications.map((n) => {
        const { icon: Icon, tone } = KIND[n.kind as NotificationKind] ?? KIND.permit_updated;
        const unread = !n.read_at;
        return (
          <li key={n.id}>
            <a
              href={`/notifications/${n.id}/open`}
              className={`flex gap-3 px-5 py-4 hover:bg-surface ${unread ? "bg-primary-soft/20" : ""}`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-full ${tone}`}
              >
                <Icon className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-ink ${unread ? "font-semibold" : ""}`}>{n.title}</p>
                {n.body && <p className="mt-0.5 text-sm text-muted">{n.body}</p>}
                <p className="mt-1 text-xs text-muted">{timeAgo(n.created_at, now)}</p>
              </div>
              {unread && (
                <span
                  className="mt-2 size-2.5 shrink-0 rounded-full bg-terracotta"
                  aria-label="Unread"
                />
              )}
            </a>
          </li>
        );
      })}
    </ul>
  );
}
