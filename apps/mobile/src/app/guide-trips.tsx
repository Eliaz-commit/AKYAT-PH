import { GUIDE_CODE_DAYS, guideCodeSchema, manilaToday } from '@akyatph/schemas';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { TrailImage } from '@/components/trail-image';
import { Badge, Button, Card, Field, Icon, IconTile, SectionTitle } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { confirm } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { dateRange, daysBetween, meetingTime, plural } from '@/lib/format';
import {
  claimGuideCode,
  fetchGuideRecords,
  fetchGuideTrips,
  leaveGuideRecord,
  type GuideTrip,
} from '@/lib/guide';
import { useSession } from '@/lib/session';

async function load(userId: string) {
  const [records, trips] = await Promise.all([fetchGuideRecords(userId), fetchGuideTrips()]);
  return { records, trips };
}

export default function GuideTripsScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const loader = useLoader(userId, () => load(userId!));
  const [adding, setAdding] = useState(false);

  // Back from a trip: headcounts may have moved.
  const { reload } = loader;
  useFocusEffect(
    useCallback(() => {
      if (userId) reload();
    }, [userId, reload]),
  );

  if (!userId) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary">Sign in to see your guide trips.</ThemedText>
        <Button label="Sign in" onPress={() => router.navigate('/account')} />
      </View>
    );
  }

  const data = loader.data;
  const today = manilaToday();
  const ahead = data?.trips.filter((t) => t.end_date >= today) ?? [];
  const past = (data?.trips.filter((t) => t.end_date < today) ?? []).reverse();

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={loader.refreshing} onRefresh={loader.refresh} />
        }>
        {!data ? (
          loader.error ? (
            <ThemedText themeColor="textSecondary">
              Your guide trips couldn&apos;t load. Pull down to try again.
            </ThemedText>
          ) : (
            <ActivityIndicator style={styles.loading} />
          )
        ) : data.records.length === 0 ? (
          <>
            <View style={styles.intro}>
              <IconTile name="hiking" size={64} />
              <ThemedText type="title" themeColor="textHeading" style={styles.centerText}>
                Guiding with AkyatPH
              </ThemedText>
              <ThemedText themeColor="textSecondary" style={styles.centerText}>
                Your operator gives you an 8-character code. Enter it once, and the trips they
                assign you show up here with the hiker list and check-in.
              </ThemedText>
            </View>
            <ClaimCode onLinked={reload} />
          </>
        ) : (
          <>
            <SectionTitle icon="calendar-clock">Trips ahead</SectionTitle>
            {ahead.length ? (
              ahead.map((trip) => <TripCard key={trip.expedition_id} trip={trip} today={today} />)
            ) : (
              <Card style={styles.empty}>
                <ThemedText type="bodyStrong" themeColor="textHeading">
                  No trips assigned yet
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                  A trip shows up here once your operator names you on its permit. You&apos;ll get a
                  notification too.
                </ThemedText>
              </Card>
            )}

            {past.length ? (
              <>
                <SectionTitle icon="history">Past trips</SectionTitle>
                {past.map((trip) => (
                  <TripCard key={trip.expedition_id} trip={trip} today={today} />
                ))}
              </>
            ) : null}

            <Card style={styles.section}>
              <ThemedText type="label" themeColor="textMuted">
                YOU GUIDE FOR
              </ThemedText>
              {data.records.map((r) => (
                <View key={r.id} style={styles.spread}>
                  <ThemedText type="bodyStrong" themeColor="textHeading" style={styles.flex}>
                    {r.operator?.name ?? 'An operator'}
                  </ThemedText>
                  <Button
                    label="Leave"
                    variant="link"
                    size="sm"
                    onPress={async () => {
                      const ok = await confirm(
                        'Stop guiding in the app?',
                        `You stop seeing ${r.operator?.name ?? 'this operator'}'s trips. They can give you a new code later.`,
                        'Leave',
                      );
                      if (!ok) return;
                      try {
                        await leaveGuideRecord(r.id);
                      } finally {
                        reload();
                      }
                    }}
                  />
                </View>
              ))}
              {adding ? (
                <ClaimCode
                  onLinked={() => {
                    setAdding(false);
                    reload();
                  }}
                />
              ) : (
                <Button
                  label="Add another operator's code"
                  variant="outline"
                  size="sm"
                  icon="plus"
                  onPress={() => setAdding(true)}
                />
              )}
            </Card>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ClaimCode({ onLinked }: { onLinked: () => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [linked, setLinked] = useState<string | null>(null);

  async function submit() {
    const parsed = guideCodeSchema.safeParse(code);
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? 'Check the code.');
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      setLinked(await claimGuideCode(parsed.data));
      setCode('');
      onLinked();
    } catch (e) {
      setProblem(errorMessage(e, "That code didn't work. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.section}>
      <Field
        label="Guide code"
        placeholder="K7MP-Q2XR"
        value={code}
        onChangeText={(text) => {
          setCode(text);
          setProblem(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        maxLength={12}
      />
      <ThemedText type="small" themeColor="textMuted">
        A code works once, for {GUIDE_CODE_DAYS} days. Ask your operator for a new one if it has
        expired.
      </ThemedText>
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
      {linked ? (
        <ThemedText type="smallStrong" themeColor="success" accessibilityLiveRegion="polite">
          You&apos;re linked as a guide for {linked}.
        </ThemedText>
      ) : null}
      <Button label="Link my account" icon="link-variant" onPress={submit} busy={busy} />
    </Card>
  );
}

function TripCard({ trip, today }: { trip: GuideTrip; today: string }) {
  const theme = useTheme();
  const days = daysBetween(today, trip.start_date);
  const when =
    trip.end_date < today
      ? null
      : days <= 0
        ? 'On the trail'
        : days === 1
          ? 'Tomorrow'
          : `In ${days} days`;
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={`${trip.trail_name}, ${dateRange(trip.start_date, trip.end_date)}`}
      onPress={() => router.push({ pathname: '/guide/[id]', params: { id: trip.expedition_id } })}>
      <Card style={styles.trip}>
        <TrailImage slug={trip.trail_slug} style={styles.thumb} />
        <View style={styles.tripBody}>
          {when ? <Badge label={when} tone={days <= 1 ? 'accent' : 'success'} /> : null}
          <ThemedText type="headlineSm" themeColor="textHeading" numberOfLines={1}>
            {trip.trail_name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {dateRange(trip.start_date, trip.end_date)} · {trip.operator_name}
          </ThemedText>
          {trip.meeting_at && trip.end_date >= today ? (
            <ThemedText type="small" themeColor="textMuted" numberOfLines={1}>
              Assembly {meetingTime(trip.meeting_at)}
            </ThemedText>
          ) : null}
          <View style={[styles.counts, { backgroundColor: theme.surfaceLow }]}>
            <Icon name="account-group-outline" size={15} color="primary" />
            <ThemedText type="smallStrong" themeColor="textHeading">
              {plural(trip.hikers, 'hiker')}
            </ThemedText>
            <ThemedText type="small" themeColor="textMuted">
              · {trip.checked_in} checked in
            </ThemedText>
          </View>
        </View>
        <Icon name="chevron-right" size={22} color="textMuted" />
      </Card>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  scroll: { width: '100%', maxWidth: MaxContentWidth },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  loading: { marginTop: Spacing.five },
  intro: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  centerText: { textAlign: 'center' },
  section: { gap: Spacing.three - 4 },
  empty: { alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.four },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1 },
  trip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  thumb: { width: 76, height: 96, borderRadius: Radius.md },
  tripBody: { flex: 1, gap: 4 },
  counts: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 2,
  },
});
