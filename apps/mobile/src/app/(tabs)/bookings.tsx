import { manilaToday } from '@akyatph/schemas';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import {
  EnterItem,
  PressableScale,
  Segments,
  Skeleton,
  useMotionProgress,
} from '@/components/motion';
import { NotificationBell } from '@/components/notification-bell';
import { ThemedText } from '@/components/themed-text';
import { place } from '@/components/trail-card';
import { TrailImage } from '@/components/trail-image';
import { AppHeader, Badge, Button, Card, Icon, IconTile } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, PageGutter, Radius, Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { BOOKING_STATUS } from '@/lib/booking-status';
import { dateRange, daysBetween, meetingTime, peso, plural } from '@/lib/format';
import { packBookedTrails } from '@/lib/offline';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

async function fetchBookings() {
  // RLS returns only this hiker's bookings.
  return must(
    await supabase
      .from('bookings')
      .select(
        'id, reference, status, seats, total_php, participants(clearances(status)), expedition:expeditions(start_date, end_date, meeting_point, meeting_at, trail:trails(name, slug, municipality, province, photo_path))',
      )
      .order('created_at', { ascending: false }),
  );
}

type Booking = NonNullable<Awaited<ReturnType<typeof fetchBookings>>>[number];

function isUpcoming(b: Booking, today: string) {
  return (
    (b.status === 'confirmed' || b.status === 'checked_in' || b.status === 'held') &&
    b.expedition.end_date >= today
  );
}

export default function BookingsScreen() {
  const theme = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id ?? null;
  const bookings = useLoader(userId, fetchBookings);

  // Keep trails of the next two weeks' trips on the phone, for the trail without signal.
  const list = bookings.data;
  const [pane, setPane] = useState<'upcoming' | 'past'>('upcoming');
  const today = manilaToday();
  const upcoming = (list ?? [])
    .filter((b) => isUpcoming(b, today))
    .sort((a, b) => a.expedition.start_date.localeCompare(b.expedition.start_date));
  const past = (list ?? []).filter((b) => !isUpcoming(b, today));
  useEffect(() => {
    if (!list) return;
    void packBookedTrails(
      list
        .filter((b) => isUpcoming(b, today) && daysBetween(today, b.expedition.start_date) <= 14)
        .map((b) => b.expedition.trail.slug),
    );
  }, [list, today]);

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
          data={pane === 'upcoming' ? upcoming : past}
          keyExtractor={(b) => b.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={bookings.refreshing} onRefresh={bookings.refresh} />
          }
          ListHeaderComponent={
            <View style={styles.header}>
              <AppHeader screen="My bookings" right={<NotificationBell />} />
              <Segments
                value={pane}
                onChange={setPane}
                options={[
                  { key: 'upcoming', label: 'Upcoming (' + upcoming.length + ')' },
                  { key: 'past', label: 'Past' },
                ]}
              />
            </View>
          }
          renderItem={({ item, index }) => (
            <EnterItem index={index} animate={index < 8}>
              <Ticket item={item} upcoming={pane === 'upcoming'} />
            </EnterItem>
          )}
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
                  {pane === 'past' ? 'No past bookings' : 'No upcoming trips'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                  {pane === 'past'
                    ? 'Finished and cancelled bookings will appear here.'
                    : 'Pick a summit and a departure to plan your next hike.'}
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

function Ticket({ item, upcoming }: { item: Booking; upcoming: boolean }) {
  const theme = useTheme();
  const status = BOOKING_STATUS[item.status];
  const trip = item.expedition;
  const open = () => router.push({ pathname: '/booking/[id]', params: { id: item.id } });
  const checks = item.participants.flatMap((p) => p.clearances);
  const done = checks.filter((c) => c.status === 'verified').length;
  const remaining = checks.length - done;

  return (
    <View style={styles.ticketGroup}>
      <PressableScale
        accessibilityRole="link"
        accessibilityLabel={
          trip.trail.name +
          ', ' +
          status.label +
          ', ' +
          dateRange(trip.start_date, trip.end_date) +
          ', view details'
        }
        onPress={open}>
        <Card style={styles.ticket}>
          <View>
            <TrailImage slug={trip.trail.slug} photo={trip.trail.photo_path} style={styles.photo} />
            <View style={styles.status}>
              {status.tone === 'success' ? (
                <View style={[styles.confirmed, { backgroundColor: theme.background }]}>
                  <Icon name="check-circle-outline" color="primary" size={15} />
                  <ThemedText type="smallStrong" themeColor="primary">
                    {status.label}
                  </ThemedText>
                </View>
              ) : (
                <Badge tone={status.tone} label={status.label} />
              )}
            </View>
          </View>
          <View style={styles.body}>
            <View style={{ gap: 4 }}>
              <ThemedText type="headline">{trip.trail.name}</ThemedText>
              <View style={styles.location}>
                <Icon name="map-marker-outline" color="textSecondary" size={16} />
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                  {place(trip.trail)}
                </ThemedText>
              </View>
            </View>
            <View style={styles.row}>
              <Icon name="calendar-blank-outline" size={18} color="primary" />
              <ThemedText type="small" style={styles.flex}>
                {dateRange(trip.start_date, trip.end_date)}
              </ThemedText>
            </View>
            {trip.meeting_point || trip.meeting_at ? (
              <View style={styles.row}>
                <Icon name="map-marker-outline" size={18} color="primary" />
                <ThemedText type="small" style={styles.flex}>
                  {[trip.meeting_point, trip.meeting_at ? meetingTime(trip.meeting_at) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </ThemedText>
              </View>
            ) : null}
            <View style={styles.row}>
              <Icon name="account-multiple-outline" size={18} color="primary" />
              <ThemedText type="small" style={styles.flex}>
                {plural(item.seats, 'hiker')} · {peso(item.total_php)}
              </ThemedText>
            </View>
          </View>
          <View style={[styles.stub, { borderColor: theme.borderStrong }]}>
            <View style={styles.flex}>
              <ThemedText type="small" themeColor="textMuted">
                Booking reference
              </ThemedText>
              <ThemedText type="smallStrong" selectable>
                {item.reference}
              </ThemedText>
            </View>
            <ThemedText type="smallStrong" themeColor="primary">
              View details
            </ThemedText>
            <Icon name="chevron-right" color="primary" size={18} />
          </View>
        </Card>
      </PressableScale>
      {upcoming && item.status !== 'held' && checks.length > 0 ? (
        <PressableScale accessibilityRole="link" onPress={open}>
          <View style={[styles.checklist, { backgroundColor: theme.surface }]}>
            <View style={styles.ring}>
              <ChecklistRing fraction={done / checks.length} />
              <ThemedText
                type="smallStrong"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={styles.fraction}>
                {done}/{checks.length}
              </ThemedText>
            </View>
            <View style={styles.flex}>
              <ThemedText type="headlineSm">Trip checklist</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {remaining
                  ? plural(remaining, 'item') + ' awaiting clearance'
                  : 'All clearances verified'}
              </ThemedText>
            </View>
            <Icon name="chevron-right" size={18} color="primary" />
          </View>
        </PressableScale>
      ) : null}
    </View>
  );
}

const ProgressCircle = Animated.createAnimatedComponent(Circle);
const circumference = 2 * Math.PI * 20;

function ChecklistRing({ fraction }: { fraction: number }) {
  const theme = useTheme();
  const progress = useMotionProgress(fraction, 820, 90);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));
  return (
    <Svg width={46} height={46} aria-hidden>
      <Circle cx={23} cy={23} r={20} fill="none" stroke={theme.borderStrong} strokeWidth={4} />
      <ProgressCircle
        cx={23}
        cy={23}
        r={20}
        fill="none"
        stroke={theme.primary}
        strokeWidth={4}
        transform="rotate(-90 23 23)"
        strokeDasharray={[circumference, circumference]}
        animatedProps={arc}
      />
    </Svg>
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
    paddingHorizontal: PageGutter,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  header: { gap: Spacing.three, marginBottom: Spacing.two },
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
  ticketGroup: { gap: 16, marginBottom: 8 },
  ticket: { borderRadius: 22, overflow: 'hidden', padding: 0, gap: 0, borderWidth: 1 },
  flex: { flex: 1 },
  photo: { width: '100%', height: 156 },
  status: { position: 'absolute', top: 14, right: 14 },
  confirmed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: Radius.full,
  },
  body: { padding: 19, gap: 16 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  stub: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 19,
    paddingVertical: 15,
    borderTopWidth: 1,
    borderStyle: 'dashed',
  },
  checklist: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 20 },
  ring: { alignItems: 'center', justifyContent: 'center' },
  fraction: { position: 'absolute', width: 34, fontSize: 11, textAlign: 'center' },
  empty: { alignItems: 'center', gap: Spacing.three - 4, paddingVertical: Spacing.four },
});
