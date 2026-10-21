import { BadgeCheck, Ban, Hourglass, ShieldAlert } from "lucide-react";
import type { Enums } from "@akyatph/db";

type Status = Enums<"operator_verification">;

const BADGES: Record<Status, { label: string; icon: typeof BadgeCheck; className: string }> = {
  verified: { label: "Verified operator", icon: BadgeCheck, className: "text-primary" },
  pending: { label: "Pending verification", icon: Hourglass, className: "text-amber-text" },
  rejected: { label: "Not approved", icon: ShieldAlert, className: "text-danger" },
  suspended: { label: "Suspended", icon: Ban, className: "text-danger" },
};

export function VerificationBadge({ status }: { status: Status }) {
  const { label, icon: Icon, className } = BADGES[status];
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold ${className}`}>
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}
