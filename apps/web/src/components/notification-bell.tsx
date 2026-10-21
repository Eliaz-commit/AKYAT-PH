"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase/client";

/**
 * The bell with the unread count, which goes up live as notifications land (Realtime
 * only sends the user's own, under RLS). Render it with key={count} so it starts over
 * from the server's count after each refresh.
 */
export function NotificationBell({
  userId,
  count,
  href = "/notifications",
  className = "",
}: {
  userId: string;
  count: number;
  href?: string;
  className?: string;
}) {
  const [arrived, setArrived] = useState(0);

  useEffect(() => {
    const supabase = getBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`notifications-${userId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          () => setArrived((n) => n + 1),
        )
        .subscribe();
    })();
    return () => {
      cancelled = true;
      if (channel) supabase.removeChannel(channel);
    };
  }, [userId]);

  const unread = count + arrived;
  return (
    <Link
      href={href}
      aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"}
      className={`relative flex size-9 items-center justify-center rounded-full text-body hover:bg-surface-sunken hover:text-primary ${className}`}
    >
      <Bell className="size-5" aria-hidden />
      {unread > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-terracotta px-1 text-[10px] font-bold text-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}
