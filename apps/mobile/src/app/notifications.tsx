import type { NotificationKind } from '@akyatph/schemas';
import { Stack, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';

import { EnterItem, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, IconTile, LoadError, type IconName } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { timeAgo } from '@/lib/format';
import {
  appRouteFor,
  fetchNotifications,
  markRead,
  useUnreadNotifications,
  type NotificationRow,
} from '@/lib/notifications';
import { useSession } from '@/lib/session';

const KIND: Record<
  NotificationKind,
  { icon: IconName; background: ThemeColor; color: ThemeColor }
> = {
  booking_confirmed: { icon: 'calendar-check', background: 'primarySoft', color: 'primary' },
  booking_expired: { icon: 'timer-sand-complete', background: 'warmBackground', color: 'warmText' },
  booking_cancelled: { icon: 'cancel', background: 'dangerBackground', color: 'danger' },
  permit_updated: { icon: 'clipboard-check-outline', background: 'primarySoft', color: 'primary' },
  clearance_reviewed: { icon: 'stethoscope', background: 'primarySoft', color: 'primary' },
  trip_completed: { icon: 'star-outline', background: 'warmBackground', color: 'warmText' },
  review_replied: {
    icon: 'message-reply-text-outline',
    background: 'surfaceHigh',
    color: 'primary',
  },
  booking_paid: {
    icon: 'ticket-confirmation-outline',
    background: 'primarySoft',
    color: 'primary',
  },
  booking_cancelled_by_hiker: { icon: 'cancel', background: 'dangerBackground', color: 'danger' },
  clearance_submitted: { icon: 'stethoscope', background: 'warmBackground', color: 'warmText' },
  review_posted: { icon: 'star-outline', background: 'warmBackground', color: 'warmText' },
  member_joined: { icon: 'account-plus-outline', background: 'surfaceHigh', color: 'primary' },
  operator_verification: {
    icon: 'check-decagram-outline',
    background: 'primarySoft',
    color: 'primary',
  },
  operator_registered: { icon: 'store-outline', background: 'surfaceHigh', color: 'primary' },
  payout_paid: { icon: 'cash-check', background: 'primarySoft', color: 'primary' },
  guide_assigned: { icon: 'hiking', background: 'primarySoft', color: 'primary' },
  new_follower: { icon: 'account-heart-outline', background: 'accentSoft', color: 'onAccentSoft' },
  post_comment: { icon: 'comment-text-outline', background: 'surfaceHigh', color: 'primary' },
  group_request: { icon: 'account-clock-outline', background: 'warmBackground', color: 'warmText' },
  group_approved: { icon: 'account-group-outline', background: 'primarySoft', color: 'primary' },
  post_reported: { icon: 'flag-outline', background: 'dangerBackground', color: 'danger' },
  trip_overdue: { icon: 'alert-octagon-outline', background: 'dangerBackground', color: 'danger' },
  trip_returned: { icon: 'flag-checkered', background: 'primarySoft', color: 'primary' },
  payment_refunded: { icon: 'cash-refund', background: 'warmBackground', color: 'warmText' },
  refund_failed: { icon: 'cash-remove', background: 'dangerBackground', color: 'danger' },
};

export default function NotificationsScreen() {
  const theme = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id ?? null;
  const list = useLoader(userId, () => fetchNotifications(userId!));
  const { unread, refreshUnread } = useUnreadNotifications();
  // "5 min ago" is counted from when the screen opened.
  const [now] = useState(Date.now);
  const [marking, setMarking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  // A new notification, or one read elsewhere, changes the count: show the list to match.
  const { reload } = list;
  const shownFor = useRef(unread);
  useEffect(() => {
    if (shownFor.current === unread) return;
    shownFor.current = unread;
    reload();
  }, [unread, reload]);

  // Signed out while open: nothing of theirs to show.
  useEffect(() => {
    if (!sessionLoading && !userId && router.canGoBack()) router.back();
  }, [sessionLoading, userId]);

  function open(n: NotificationRow) {
    const route = appRouteFor(n.link);
    if (!n.read_at) {
      // Opening doesn't wait for the write; the list and badge catch up through Realtime.
      markRead([n.id]).then(refreshUnread, () => {});
    }
    if (route) router.push(route);
  }

  async function markAll() {
    setMarking(true);
    setProblem(null);
    try {
      await markRead();
      refreshUnread();
      reload();
    } catch {
      setProblem("Those didn't mark as read. Try again.");
    } finally {
      setMarking(false);
    }
  }

  const items = list.data ?? [];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: 'Notifications',
          headerRight: () =>
            unread > 0 ? (
              <Button
                label="Mark all read"
                variant="link"
                size="sm"
                busy={marking}
                onPress={markAll}
              />
            ) : null,
        }}
      />
      <FlatList
        style={styles.list}
        data={items}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={list.refresh} />}
        ListHeaderComponent={
          problem ? (
            <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
              {problem}
            </ThemedText>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <EnterItem index={index}>
            <Row n={item} now={now} onPress={() => open(item)} />
          </EnterItem>
        )}
        ListEmptyComponent={
          list.loading || sessionLoading ? (
            <ActivityIndicator style={styles.loading} />
          ) : !userId ? (
            <Card style={styles.empty}>
              <IconTile name="bell-outline" size={56} background="primarySoft" color="primary" />
              <ThemedText type="headlineSm" themeColor="textHeading">
                Sign in to see notifications
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                Booking confirmations and permit updates for your trips show up here.
              </ThemedText>
              <Button label="Sign in" onPress={() => router.navigate('/account')} />
            </Card>
          ) : list.error ? (
            <LoadError onRetry={list.refresh}>Notifications couldn&apos;t load.</LoadError>
          ) : (
            <Card style={styles.empty}>
              <IconTile name="bell-outline" size={56} background="primarySoft" color="primary" />
              <ThemedText type="headlineSm" themeColor="textHeading">
                Nothing yet
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                Booking confirmations, permit updates, and messages about your trips show up here.
              </ThemedText>
            </Card>
          )
        }
      />
    </View>
  );
}

function Row({ n, now, onPress }: { n: NotificationRow; now: number; onPress: () => void }) {
  const theme = useTheme();
  const kind = KIND[n.kind as NotificationKind] ?? KIND.permit_updated;
  const unread = !n.read_at;
  const route = appRouteFor(n.link);
  // Operator and admin pages only exist on the website.
  const webOnly = !route && !!n.link;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'Unread. ' : ''}${n.title}`}
      accessibilityHint={webOnly ? 'Open the AkyatPH website to see this' : undefined}
      onPress={onPress}
      style={[
        styles.row,
        {
          backgroundColor: unread ? theme.surfaceLow : theme.card,
          borderColor: unread ? theme.primarySoft : theme.border,
        },
      ]}>
      <IconTile name={kind.icon} background={kind.background} color={kind.color} size={42} />
      <View style={styles.flex}>
        <ThemedText type={unread ? 'bodyStrong' : 'body'} themeColor="textHeading">
          {n.title}
        </ThemedText>
        {n.body ? (
          <ThemedText type="small" themeColor="textSecondary">
            {n.body}
          </ThemedText>
        ) : null}
        <ThemedText type="small" themeColor="textMuted" style={styles.time}>
          {timeAgo(n.created_at, now)}
          {webOnly ? ' · On the AkyatPH website' : ''}
        </ThemedText>
      </View>
      {unread ? (
        <View style={[styles.dot, { backgroundColor: theme.accent }]} accessibilityElementsHidden />
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  list: { width: '100%', maxWidth: MaxContentWidth },
  content: { padding: Spacing.three, gap: Spacing.two + 2, paddingBottom: Spacing.six },
  loading: { marginTop: Spacing.five },
  flex: { flex: 1, gap: 2 },
  centerText: { textAlign: 'center' },
  empty: { alignItems: 'center', gap: Spacing.three - 4, paddingVertical: Spacing.four },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three - 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    padding: Spacing.three - 4,
  },
  time: { marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 6 },
});
