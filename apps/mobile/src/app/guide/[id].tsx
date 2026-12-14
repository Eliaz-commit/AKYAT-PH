import { GUIDE_LIST_DAYS_AFTER, manilaToday, type ClearanceStatus } from '@akyatph/schemas';
import { Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { haptic, PopIn, useMotionProgress } from '@/components/motion';
import { ReturnCard } from '@/components/return-card';
import { ThemedText } from '@/components/themed-text';
import { TrailImage } from '@/components/trail-image';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Notice,
  type BadgeTone,
  type IconName,
} from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { confirm } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { dateRange, daysBetween, formatDate, meetingTime, plural } from '@/lib/format';
import {
  checkInBooking,
  fetchGuideTrips,
  fetchManifest,
  groupByBooking,
  type GuideTrip,
  type ManifestHiker,
} from '@/lib/guide';

type Loaded = { trip: GuideTrip | null; hikers: ManifestHiker[] | null; closed: boolean };

async function load(id: string): Promise<Loaded> {
  const trips = await fetchGuideTrips();
  const trip = trips.find((t) => t.expedition_id === id) ?? null;
  if (!trip) return { trip: null, hikers: null, closed: false };
  try {
    return { trip, hikers: await fetchManifest(id), closed: false };
  } catch (e) {
    if (typeof e === 'object' && e !== null && 'hint' in e && e.hint === 'manifest_closed') {
      return { trip, hikers: null, closed: true };
    }
    throw e;
  }
}

export default function GuideTripScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refreshing, refresh, reload } = useLoader(id ?? null, () =>
    load(id),
  );

  // Another guide or the operator may check groups in too.
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (loading || error || !data?.trip) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loading ? (
          <ActivityIndicator />
        ) : (
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            {error
              ? "This trip couldn't load. Go back and try again."
              : "This trip isn't on your guide list anymore."}
          </ThemedText>
        )}
      </View>
    );
  }

  const { trip, hikers, closed } = data;
  const today = manilaToday();
  // Check-in opens the day before the trip, once the permit is cleared (check_in_booking()).
  const opensOn = daysBetween(today, trip.start_date) > 1 ? trip.start_date : null;
  const checkInBlocked =
    trip.permit_stage !== 'cleared'
      ? 'Check-in opens once the permit has cleared.'
      : opensOn
        ? `Check-in opens the day before the trip (${formatDate(addDay(trip.start_date, -1))}).`
        : trip.status !== 'published'
          ? 'This trip is closed.'
          : null;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: trip.trail_name }} />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <Card style={styles.summary}>
          <TrailImage slug={trip.trail_slug} style={styles.hero} scrim>
            <View style={styles.heroBottom}>
              <ThemedText type="title" style={styles.white}>
                {trip.trail_name}
              </ThemedText>
              <ThemedText type="small" style={styles.white}>
                {trip.title}
              </ThemedText>
            </View>
          </TrailImage>
          <View style={styles.summaryBody}>
            <Fact icon="calendar-blank-outline">
              {`${dateRange(trip.start_date, trip.end_date)} · ${trip.operator_name}`}
            </Fact>
            {trip.meeting_point ? (
              <Fact icon="map-marker-outline">
                {trip.meeting_at
                  ? `${trip.meeting_point} · ${meetingTime(trip.meeting_at)}`
                  : trip.meeting_point}
              </Fact>
            ) : null}
            <CheckInMeter done={trip.checked_in} total={trip.hikers} />
          </View>
        </Card>

        <ReturnCard expeditionId={trip.expedition_id} checkedIn={trip.checked_in} />

        {closed ? (
          <Notice icon="lock-outline" title="The hiker list has closed">
            {`It closes ${GUIDE_LIST_DAYS_AFTER} days after the trip, to keep hikers' details private. The operator keeps the full manifest.`}
          </Notice>
        ) : hikers && hikers.length === 0 ? (
          <Card style={styles.empty}>
            <ThemedText type="bodyStrong" themeColor="textHeading">
              No paid hikers yet
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
              Groups show up here once they pay.
            </ThemedText>
          </Card>
        ) : (
          <>
            {checkInBlocked ? <Notice icon="information-outline">{checkInBlocked}</Notice> : null}
            {groupByBooking(hikers ?? []).map(({ booking, hikers: group }) => (
              <Group
                key={booking.booking_id}
                booking={booking}
                hikers={group}
                canCheckIn={!checkInBlocked}
                onChanged={reload}
              />
            ))}
          </>
        )}

        <View style={styles.privacy}>
          <Icon name="shield-lock-outline" size={14} color="textMuted" />
          <ThemedText type="small" themeColor="textMuted" style={styles.flex}>
            Hikers&apos; details are for this trip only. Don&apos;t share or screenshot them.
          </ThemedText>
        </View>
      </ScrollView>
    </View>
  );
}

function addDay(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

function Fact({ icon, children }: { icon: IconName; children: string }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={16} color="textSecondary" />
      <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
        {children}
      </ThemedText>
    </View>
  );
}

function CheckInMeter({ done, total }: { done: number; total: number }) {
  const theme = useTheme();
  const progress = useMotionProgress(total > 0 ? Math.min(1, done / total) : 0, 650, 120);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.get() }] }));
  return (
    <View style={styles.meter}>
      <View style={styles.spread}>
        <ThemedText type="smallStrong" themeColor="textHeading">
          Checked in
        </ThemedText>
        <ThemedText type="smallStrong" themeColor="textHeading">
          {done} of {total}
        </ThemedText>
      </View>
      <View
        style={[styles.track, { backgroundColor: theme.surface }]}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: total, now: done }}>
        <Animated.View style={[styles.fill, { backgroundColor: theme.primary }, fill]} />
      </View>
    </View>
  );
}

const MEDICAL: Record<ClearanceStatus, { label: string; tone: BadgeTone }> = {
  verified: { label: 'Medical OK', tone: 'success' },
  submitted: { label: 'Medical in review', tone: 'warning' },
  missing: { label: 'No medical', tone: 'accent' },
  rejected: { label: 'Medical rejected', tone: 'danger' },
};

function Group({
  booking,
  hikers,
  canCheckIn,
  onChanged,
}: {
  booking: ManifestHiker;
  hikers: ManifestHiker[];
  canCheckIn: boolean;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const checkedIn = booking.checked_in_at !== null;

  async function checkIn() {
    const ok = await confirm(
      `Check in ${booking.reference}?`,
      `${plural(hikers.length, 'hiker')}: ${hikers.map((h) => h.full_name).join(', ')}.`,
      'Check in',
    );
    if (!ok) return;
    setBusy(true);
    setProblem(null);
    try {
      await checkInBooking(booking.booking_id);
      haptic.success();
      onChanged();
    } catch (e) {
      setProblem(errorMessage(e, "Check-in didn't go through. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={[styles.group, checkedIn && { borderColor: theme.primarySoft }]}>
      <View style={styles.spread}>
        <ThemedText type="smallStrong" themeColor="textSecondary" selectable>
          {booking.reference}
        </ThemedText>
        {checkedIn ? (
          <PopIn>
            <Badge label="Checked in" tone="success" icon="check-circle-outline" />
          </PopIn>
        ) : (
          <Badge label={plural(hikers.length, 'hiker')} />
        )}
      </View>
      {hikers.map((h) => (
        <View key={h.participant_id} style={[styles.hiker, { borderTopColor: theme.border }]}>
          <View style={styles.row}>
            <Avatar name={h.full_name} size={40} />
            <View style={styles.flex}>
              <ThemedText type="bodyStrong" themeColor="textHeading">
                {h.full_name}
                {h.is_booker ? (
                  <ThemedText type="small" themeColor="textMuted">
                    {'  '}Booker
                  </ThemedText>
                ) : null}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {h.age} years old
              </ThemedText>
            </View>
            {h.phone ? <CallButton label={`Call ${h.full_name}`} phone={h.phone} /> : null}
          </View>
          <View style={styles.badges}>
            {h.medical ? (
              <Badge label={MEDICAL[h.medical].label} tone={MEDICAL[h.medical].tone} />
            ) : null}
            <Badge
              label={h.orientation === 'verified' ? 'Orientation done' : 'No orientation'}
              tone={h.orientation === 'verified' ? 'success' : 'neutral'}
            />
            <Badge
              label={h.fees === 'verified' ? 'Fees paid' : 'Fees pending'}
              tone={h.fees === 'verified' ? 'success' : 'neutral'}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Call ${h.emergency_contact_name}, emergency contact of ${h.full_name}`}
            onPress={() => Linking.openURL(`tel:${h.emergency_contact_phone}`)}
            style={({ pressed }) => [
              styles.emergency,
              { backgroundColor: theme.accentTint, borderColor: theme.accentSoft },
              pressed && styles.pressed,
            ]}>
            <Icon name="phone-alert-outline" size={16} color="accent" />
            <ThemedText type="small" themeColor="onAccentSoft" style={styles.flex}>
              Emergency: {h.emergency_contact_name} · {h.emergency_contact_phone}
            </ThemedText>
          </Pressable>
        </View>
      ))}
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
      {!checkedIn && booking.booking_status === 'confirmed' ? (
        <Button
          label={`Check in ${hikers.length === 1 ? 'hiker' : `group of ${hikers.length}`}`}
          icon="account-check-outline"
          onPress={checkIn}
          busy={busy}
          disabled={!canCheckIn}
        />
      ) : null}
    </Card>
  );
}

function CallButton({ label, phone }: { label: string; phone: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => Linking.openURL(`tel:${phone}`)}
      style={({ pressed }) => [
        styles.call,
        { backgroundColor: theme.primarySoft },
        pressed && styles.pressed,
      ]}>
      <Icon name="phone-outline" size={18} color="onPrimarySoft" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  scroll: { width: '100%', maxWidth: MaxContentWidth },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  centerText: { textAlign: 'center' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  spread: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  pressed: { opacity: 0.75 },
  white: { color: '#FFFFFF' },
  summary: { padding: 0, gap: 0, overflow: 'hidden' },
  hero: { height: 150 },
  heroBottom: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: Spacing.three,
  },
  summaryBody: { padding: Spacing.three, gap: Spacing.two },
  meter: { gap: 6, marginTop: Spacing.one },
  track: { height: 8, borderRadius: Radius.full, overflow: 'hidden' },
  fill: { height: '100%', width: '100%', transformOrigin: 'left' },
  empty: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
  group: { gap: Spacing.three - 4 },
  hiker: {
    gap: Spacing.two,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three - 4,
  },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  emergency: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two,
  },
  call: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacy: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center', marginTop: Spacing.two },
});
