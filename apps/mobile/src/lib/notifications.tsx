import type { Href } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { useSession } from './session';
import { supabase } from './supabase';

// Notifications are written by database triggers (see the notifications migration).
// RLS returns only the signed-in user's own rows, over the API and over Realtime.

type UnreadState = { unread: number; refreshUnread: () => void };

const UnreadContext = createContext<UnreadState>({ unread: 0, refreshUnread: () => {} });

/** Keeps the unread count live: on sign-in, on new or read notifications, and on app focus. */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  // Tagged with the user it was counted for, so a sign-out never shows the last count.
  const [counted, setCounted] = useState<{ userId: string; unread: number } | null>(null);

  const refreshUnread = useCallback(() => {
    if (!userId) return;
    void countUnread(userId).then((unread) => {
      if (unread !== null) setCounted({ userId, unread });
    });
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void countUnread(userId).then((unread) => {
      if (active && unread !== null) setCounted({ userId, unread });
    });
    const channel = supabase
      .channel(`notifications-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        refreshUnread,
      )
      .subscribe();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshUnread();
    });
    return () => {
      active = false;
      supabase.removeChannel(channel);
      appState.remove();
    };
  }, [userId, refreshUnread]);

  const unread = counted && counted.userId === userId ? counted.unread : 0;
  return <UnreadContext value={{ unread, refreshUnread }}>{children}</UnreadContext>;
}

/** How many of the user's notifications are unread, or null if it couldn't be counted. */
async function countUnread(userId: string): Promise<number | null> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .is('read_at', null);
  return error ? null : (count ?? 0);
}

export function useUnreadNotifications() {
  return useContext(UnreadContext);
}

export async function fetchNotifications(userId: string) {
  const { data, error } = await supabase
    .from('notifications')
    .select('id, kind, title, body, link, read_at, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data;
}

export type NotificationRow = Awaited<ReturnType<typeof fetchNotifications>>[number];

/** Marks some notifications read, or all of them when no ids are given. */
export async function markRead(ids?: string[]) {
  const { error } = await supabase.rpc('mark_notifications_read', ids ? { p_ids: ids } : {});
  if (error) throw error;
}

const UUID = '[0-9a-f-]{36}';

/**
 * Where a notification opens in the app. Links are written for the website, so the hiker
 * pages map to their screens here. Operator and admin pages live only on the web: null.
 */
export function appRouteFor(link: string | null): Href | null {
  if (!link) return null;
  const path = link.split(/[?#]/)[0];
  const booking = path.match(new RegExp(`^/bookings/(${UUID})$`, 'i'));
  if (booking) return { pathname: '/booking/[id]', params: { id: booking[1] } };
  const trail = path.match(/^\/trails\/([a-z0-9-]+)$/i);
  if (trail) return { pathname: '/trail/[slug]', params: { slug: trail[1] } };
  const hiker = path.match(new RegExp(`^/hikers/(${UUID})$`, 'i'));
  if (hiker) return { pathname: '/hiker/[id]', params: { id: hiker[1] } };
  const post = path.match(new RegExp(`^/community/posts/(${UUID})$`, 'i'));
  if (post) return { pathname: '/post/[id]', params: { id: post[1] } };
  const group = path.match(new RegExp(`^/groups/(${UUID})$`, 'i'));
  if (group) return { pathname: '/group/[id]', params: { id: group[1] } };
  if (path === '/bookings') return '/bookings';
  if (path === '/account') return '/account';
  if (path === '/notifications') return '/notifications';
  return null;
}
