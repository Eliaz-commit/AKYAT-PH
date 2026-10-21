"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase/client";

type Toast = { id: number; text: string };

const TABLES = ["bookings", "permits", "clearances"] as const;

/**
 * Re-renders the page when bookings, permits, or clearances change, and says so when a
 * booking lands. Realtime applies RLS to each subscriber, so the operator only hears
 * about their own trips.
 */
export function LiveUpdates({ expeditionId }: { expeditionId?: string }) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(0);

  useEffect(() => {
    const supabase = getBrowserClient();
    let refreshTimer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;

    // Several rows change in one booking (booking, participants, clearances), so batch them.
    const scheduleRefresh = () => {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(() => router.refresh(), 400);
    };
    const toast = (text: string) => {
      const id = nextId.current++;
      setToasts((t) => [...t.slice(-2), { id, text }]);
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
    };

    (async () => {
      // Subscribe with the user's token, or RLS would treat the socket as anonymous.
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);

      channel = supabase.channel(`operator-live-${expeditionId ?? "all"}`);
      for (const table of TABLES) {
        const filter =
          expeditionId && table !== "clearances" ? `expedition_id=eq.${expeditionId}` : undefined;
        channel.on(
          "postgres_changes",
          { event: "*", schema: "public", table, filter },
          (payload) => {
            if (table === "bookings" && payload.eventType === "INSERT") {
              const seats = Number((payload.new as { seats?: number }).seats ?? 1);
              toast(`New booking: ${seats} ${seats === 1 ? "seat" : "seats"} held`);
            } else if (
              table === "bookings" &&
              payload.eventType === "UPDATE" &&
              (payload.new as { status?: string }).status === "confirmed" &&
              (payload.old as { status?: string }).status !== "confirmed"
            ) {
              toast("A booking was paid");
            }
            scheduleRefresh();
          },
        );
      }
      channel.subscribe((status) => setConnected(status === "SUBSCRIBED"));
    })();

    return () => {
      cancelled = true;
      clearTimeout(refreshTimer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [router, expeditionId]);

  return (
    <>
      <span
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted"
        title={connected ? "Bookings appear here as they happen" : "Connecting to live updates"}
      >
        <span
          className={`size-2 rounded-full ${connected ? "bg-primary-hover" : "bg-line-strong"}`}
          aria-hidden
        />
        {connected ? "Live" : "Connecting…"}
      </span>
      <div
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2"
        role="status"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-center gap-3 rounded-card bg-ink px-4 py-3 text-sm font-semibold text-white shadow-modal"
          >
            <span className="size-2 rounded-full bg-primary-soft" aria-hidden />
            {t.text}
            <button
              type="button"
              onClick={() => setToasts((all) => all.filter((x) => x.id !== t.id))}
              className="ml-2 rounded p-0.5 text-white/70 hover:text-white"
              aria-label="Dismiss"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
