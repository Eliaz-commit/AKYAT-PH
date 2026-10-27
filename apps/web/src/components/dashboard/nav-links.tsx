"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  ChartColumn,
  ClipboardCheck,
  Contact,
  Footprints,
  LayoutGrid,
  MessagesSquare,
  Mountain,
  ScrollText,
  Settings,
  Star,
  Ticket,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

// Icons are looked up by name because Server Components can't pass components to Client Components.
const ICONS = {
  overview: LayoutGrid,
  expeditions: Footprints,
  permits: ClipboardCheck,
  guides: Users,
  team: Contact,
  notifications: Bell,
  settings: Settings,
  operators: BadgeCheck,
  trails: Mountain,
  bookings: Ticket,
  audit: ScrollText,
  reviews: Star,
  analytics: ChartColumn,
  payouts: Wallet,
  community: MessagesSquare,
} satisfies Record<string, LucideIcon>;

export type NavItem = {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
  badge?: number;
  /** Match only this exact path, for the section's root page. */
  exact?: boolean;
};

export function NavLinks({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-4 lg:pb-0">
      {items.map((item) => {
        const active = item.exact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = ICONS[item.icon];
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors lg:px-4 lg:py-3 lg:text-[15px] ${
              active ? "bg-primary text-white" : "text-body hover:bg-surface-sunken"
            }`}
          >
            <Icon className="size-5" aria-hidden />
            <span>{item.label}</span>
            {item.badge ? (
              <span
                className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold ${
                  active ? "bg-white/20 text-white" : "bg-terracotta text-white"
                }`}
              >
                {item.badge}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
