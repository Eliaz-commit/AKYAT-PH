import { manilaToday } from '@akyatph/schemas';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnterItem, PressableScale, Skeleton } from '@/components/motion';
import { NotificationBell } from '@/components/notification-bell';
import { ThemedText } from '@/components/themed-text';
import { TrailImage } from '@/components/trail-image';
import { AppHeader, Badge, Button, Card, Icon, IconTile } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { BOOKING_STATUS } from '@/lib/booking-status';
import { dateRange, daysBetween, peso, plural } from '@/lib/format';
import { packBookedTrails } from '@/lib/offline';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

async function fetchBookings() {
  // RLS returns only this hiker's bookings.
  return must(
    await supabase
      .from('bookings')
      .select(
        'id, reference, status, seats, total_php, expedition:expeditions(title, start_date, end_date, trail:trails(name, slug, photo_path))',
      )
      .order('created_at', { ascending: false }),
  );
}

export default function BookingsScreen() {
  const theme = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id ?? null;
  const bookings = useLoader(userId, fetchBookings);

  // Keep trails of the next two weeks' trips on the phone, for the trail without signal.
  const list = bookings.data;
  useEffect(() => {
    if (!list) return;
    const today = manilaToday();
    void packBookedTrails(
      list
        .filter(
          (b) =>
            (b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'held') &&
            b.expedition.end_date >= today &&
            daysBetween(today, b.expedition.start_date) <= 14,
        )
        .map((b) => b.expedition.trail.slug),
    );
  }, [list]);

  // Come back from a booking to an up-to-date list.
  const { reload } = bookings;
  useFocusEffect(
    useCallback(() => {
      if (userId) reload();
    }, [userId, reload]),
  );

  if (sessionLoading) return <Centered loading />;
  if (!userId) {
    return (
      <Centered>
        <IconTile
          name="ticket-confirmation-outline"
          size={64}
          background="primarySoft"
          color="primary"
        />
        <ThemedText type="title" themeColor="textHeading">
          Your trips show up here
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          Sign in to see your bookings, permit status, and medical clearances.
        </ThemedText>
        <Button label="Sign in" onPress={() => router.navigate('/account')} />
      </Centered>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <FlatList
          data={bookings.data ?? []}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={bookings.refreshing} onRefresh={bookings.refresh} />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <AppHeader screen="Bookings" right={<NotificationBell />} />
              <ThemedText type="title" themeColor="textHeading" style={styles.title}>
                My bookings
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Permits, payments, and medical clearances for every trip.
              </ThemedText>
            </View>
          }
          renderItem={({ item, index }) => {
            const status = BOOKING_STATUS[item.status];
            const trip = item.expedition;
            const days = daysBetween(manilaToday(), trip.start_date);
            const soon =
              (item.status === 'confirmed' || item.status === 'held') && days >= 0
                ? days === 0
                  ? 'Today'
                  : days === 1
                    ? 'Tomorrow'
                    : `In ${days} days`
                : null;
            return (
              // Rows that render on first load rise in; ones reached by scrolling just appear.
              <EnterItem index={index} animate={index < 8}>
                <PressableScale
                  accessibilityRole="link"
                  accessibilityLabel={`${trip.trail.name}, ${status.label}`}
                  onPress={() =>
                    router.push({ pathname: '/booking/[id]', params: { id: item.id } })
                  }>
                  <Card style={styles.card}>
                    <TrailImage
                      slug={trip.trail.slug}
                      photo={trip.trail.photo_path}
                      style={styles.thumb}
                    />
                    <View style={styles.cardBody}>
                      <View style={styles.badges}>
                        <Badge label={status.label} tone={status.tone} />
                        {soon ? <Badge label={soon} icon="timer-sand" /> : null}
                      </View>
                      <ThemedText type="headlineSm" themeColor="textHeading" numberOfLines={1}>
                        {trip.trail.name}
                      </ThemedText>
                      <View style={styles.row}>
                        <Icon name="calendar-blank-outline" size={14} color="textSecondary" />
                        <ThemedText type="small" themeColor="textSecondary">
                          {dateRange(trip.start_date, trip.end_date)}
                        </ThemedText>
                      </View>
                      <View style={styles.spread}>
                        <ThemedText type="small" themeColor="textMuted">
                          {plural(item.seats, 'hiker')} · {item.reference}
                        </ThemedText>
                        <ThemedText type="smallStrong" themeColor="accent">
                          {peso(item.total_php)}
                        </ThemedText>
                      </View>
                    </View>
                    <Icon name="chevron-right" size={22} color="textMuted" />
                  </Card>
                </PressableScale>
              </EnterItem>
            );
          }}
          ListEmptyComponent={
            bookings.error ? (
              <ThemedText themeColor="textSecondary">
                Bookings couldn&apos;t load. Pull down to try again.
              </ThemedText>
            ) : bookings.loading ? (
              <View style={styles.placeholder}>
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} style={styles.skeletonRow} />
                ))}
              </View>
            ) : (
              <Card style={styles.empty}>
                <IconTile
                  name="image-filter-hdr"
                  size={56}
                  background="primarySoft"
                  color="primary"
                />
                <ThemedText type="headlineSm" themeColor="textHeading">
                  No bookings yet
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                  Pick a summit and a departure. Your permit status shows up here.
                </ThemedText>
                <Button label="Find a climb" onPress={() => router.navigate('/')} />
              </Card>
            )
          }
        />
      </SafeAreaView>
    </View>
  );
}

function Centered({ children, loading }: { children?: ReactNode; loading?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      {loading ? <ActivityIndicator /> : children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: { flex: 1, maxWidth: MaxContentWidth },
  list: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  header: { gap: Spacing.one, marginBottom: Spacing.two },
  title: { marginTop: Spacing.four },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  centerText: { textAlign: 'center' },
  placeholder: { gap: Spacing.three },
  skeletonRow: { height: 108 },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  thumb: { width: 76, height: 76, borderRadius: Radius.md },
  cardBody: { flex: 1, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  spread: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 4 },
  empty: { alignItems: 'center', gap: Spacing.three - 4, paddingVertical: Spacing.four },
});
