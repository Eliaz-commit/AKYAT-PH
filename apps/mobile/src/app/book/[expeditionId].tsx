import {
  HOLD_MINUTES,
  MAX_PARTY_SIZE,
  MEDICAL_RETENTION_DAYS,
  holdSeatsInputSchema,
} from '@akyatph/schemas';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';

import { CountUp, haptic } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { DifficultyBadge, masl, place } from '@/components/trail-card';
import { TrailImage } from '@/components/trail-image';
import {
  Avatar,
  BottomBar,
  Button,
  Card,
  Checkbox,
  DateField,
  Field,
  Icon,
  IconTile,
  SectionTitle,
  Stepper,
} from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import { dateRange, meetingTime, peso, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Hiker = {
  fullName: string;
  birthdate: string;
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

const EMPTY_HIKER: Hiker = {
  fullName: '',
  birthdate: '',
  phone: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
};

type HikerErrors = Partial<Record<keyof Hiker, string>>;

// The schema refuses birthdates over 120 years ago; the picker stops there too.
const now = new Date();
const OLDEST_BIRTHDATE = new Date(now.getFullYear() - 120, now.getMonth(), now.getDate());

async function fetchTrip(expeditionId: string, userId: string) {
  const [trip, profile] = await Promise.all([
    supabase
      .from('expeditions')
      .select(
        'id, title, start_date, end_date, capacity, seats_taken, price_php, meeting_point, meeting_at, trail:trails(slug, name, province, municipality, masl, difficulty, photo_path), operator:operators(name)',
      )
      .eq('id', expeditionId)
      .maybeSingle()
      .then(must),
    supabase
      .from('profiles')
      .select('full_name, phone, emergency_contact_name, emergency_contact_phone')
      .eq('id', userId)
      .maybeSingle()
      .then(must),
  ]);
  return { trip, profile };
}

export default function BookScreen() {
  const { expeditionId } = useLocalSearchParams<{ expeditionId: string }>();
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id ?? null;

  if (sessionLoading) return <Centered loading />;
  if (!userId) {
    return (
      <Centered>
        <IconTile name="account-lock-outline" size={64} background="primarySoft" color="primary" />
        <ThemedText type="title" themeColor="textHeading">
          Sign in to book
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          Your booking, permit status, and medical certificates live in your account.
        </ThemedText>
        <Button label="Sign in" onPress={() => router.navigate('/account')} />
      </Centered>
    );
  }
  return <BookingForm key={expeditionId} expeditionId={expeditionId} userId={userId} />;
}

function BookingForm({ expeditionId, userId }: { expeditionId: string; userId: string }) {
  const theme = useTheme();
  const { data, loading, error } = useLoader(`${expeditionId}:${userId}`, () =>
    fetchTrip(expeditionId, userId),
  );
  const [hikers, setHikers] = useState<Hiker[] | null>(null);
  const [consent, setConsent] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [errors, setErrors] = useState<HikerErrors[]>([]);
  const [busy, setBusy] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  // Where each hiker card and the consent box sit in the scroll view, to scroll to an error.
  const hikerY = useRef<number[]>([]);
  const consentY = useRef(0);
  const scrollTo = (y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - Spacing.three) });

  if (loading) return <Centered loading />;
  if (error || !data?.trip) {
    return (
      <Centered>
        <ThemedText themeColor="textSecondary">
          {error
            ? "This trip couldn't load. Go back and try again."
            : 'This trip is no longer available.'}
        </ThemedText>
      </Centered>
    );
  }

  const { trip, profile } = data;
  // The booker's details come from their profile the first time the form shows.
  const party = hikers ?? [
    {
      ...EMPTY_HIKER,
      fullName: profile?.full_name ?? '',
      phone: profile?.phone ?? '',
      emergencyContactName: profile?.emergency_contact_name ?? '',
      emergencyContactPhone: profile?.emergency_contact_phone ?? '',
    },
  ];
  const seatsLeft = trip.capacity - trip.seats_taken;
  const maxParty = Math.max(1, Math.min(seatsLeft, MAX_PARTY_SIZE));
  const total = trip.price_php * party.length;

  const update = (index: number, field: keyof Hiker, value: string) => {
    setHikers(party.map((h, i) => (i === index ? { ...h, [field]: value } : h)));
    if (errors[index]?.[field])
      setErrors(errors.map((e, i) => (i === index ? { ...e, [field]: undefined } : e)));
  };

  const resize = (count: number) =>
    setHikers(
      count > party.length
        ? [...party, ...Array.from({ length: count - party.length }, () => EMPTY_HIKER)]
        : party.slice(0, count),
    );

  async function submit() {
    setProblem(null);
    setErrors([]);
    const parsed = holdSeatsInputSchema.safeParse({
      expeditionId: trip!.id,
      consent,
      participants: party.map((h, i) => ({
        fullName: h.fullName,
        birthdate: h.birthdate.trim(),
        phone: h.phone.trim() || undefined,
        emergencyContactName: h.emergencyContactName,
        emergencyContactPhone: h.emergencyContactPhone,
        isBooker: i === 0,
      })),
    });
    if (!parsed.success) {
      // Show every field's error under that field, then scroll to the first one.
      const next: HikerErrors[] = party.map(() => ({}));
      let firstHiker: number | null = null;
      for (const issue of parsed.error.issues) {
        const [, index, field] = issue.path;
        if (typeof index === 'number' && typeof field === 'string' && next[index]) {
          next[index][field as keyof Hiker] ??= issue.message;
          firstHiker = Math.min(firstHiker ?? index, index);
        }
      }
      setErrors(next);
      if (firstHiker !== null) {
        scrollTo(hikerY.current[firstHiker] ?? 0);
      } else {
        setProblem(parsed.error.issues[0].message);
        scrollTo(consentY.current);
      }
      return;
    }

    setBusy(true);
    const { data: booking, error: holdError } = await supabase.rpc('hold_seats', {
      p_expedition_id: parsed.data.expeditionId,
      p_consent: parsed.data.consent,
      p_participants: parsed.data.participants.map((p) => ({
        full_name: p.fullName,
        birthdate: p.birthdate,
        phone: p.phone ?? null,
        emergency_contact_name: p.emergencyContactName,
        emergency_contact_phone: p.emergencyContactPhone,
        is_booker: p.isBooker,
      })),
    });
    setBusy(false);
    if (holdError || !booking) {
      setProblem(errorMessage(holdError));
      scroll.current?.scrollToEnd();
      return;
    }
    haptic.tap();
    router.replace({ pathname: '/booking/[id]', params: { id: booking.id } });
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: 'Checkout' }} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flexFull}>
        <ScrollView
          ref={scroll}
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled">
          <Card tone="surfaceLow" style={styles.steps}>
            <View style={styles.spread}>
              <ThemedText type="label" themeColor="accent">
                EXPEDITION CHECKOUT
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Step 1 of 2
              </ThemedText>
            </View>
            <View style={[styles.progress, { backgroundColor: theme.surfaceHigh }]}>
              <View style={[styles.progressFill, { backgroundColor: theme.primary }]} />
            </View>
            <View style={styles.spread}>
              <View style={styles.row}>
                <Icon name="check-circle" size={18} color="primary" />
                <ThemedText type="smallStrong" themeColor="textHeading">
                  1. Hikers
                </ThemedText>
              </View>
              <View style={styles.row}>
                <Icon name="radiobox-blank" size={18} color="textMuted" />
                <ThemedText type="small" themeColor="textMuted">
                  2. Payment
                </ThemedText>
              </View>
            </View>
          </Card>

          <Card style={styles.summary}>
            <TrailImage slug={trip.trail.slug} photo={trip.trail.photo_path} style={styles.thumb}>
              <View style={styles.thumbTag}>
                <ThemedText type="label" style={styles.white}>
                  {masl(trip.trail.masl)}
                </ThemedText>
              </View>
            </TrailImage>
            <View style={styles.summaryText}>
              <View style={styles.row}>
                <Icon name="check-decagram" size={14} color="accent" />
                <ThemedText type="label" themeColor="accent" numberOfLines={1} style={styles.flex}>
                  {trip.operator.name.toUpperCase()}
                </ThemedText>
              </View>
              <ThemedText type="headlineSm" themeColor="textHeading">
                {trip.title}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {place(trip.trail)}
              </ThemedText>
              <DifficultyBadge difficulty={trip.trail.difficulty} />
            </View>
          </Card>

          <Card>
            <View style={styles.row}>
              <Icon name="calendar-month-outline" size={18} color="primary" />
              <ThemedText type="bodyStrong" themeColor="textHeading">
                {dateRange(trip.start_date, trip.end_date)}
              </ThemedText>
            </View>
            {trip.meeting_point ? (
              <View style={styles.row}>
                <Icon name="map-marker-outline" size={18} color="primary" />
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                  Meet at {trip.meeting_point}
                  {trip.meeting_at ? `, ${meetingTime(trip.meeting_at)}` : ''}
                </ThemedText>
              </View>
            ) : null}
          </Card>

          <Card>
            <View style={styles.spread}>
              <View style={styles.flex}>
                <ThemedText type="headlineSm" themeColor="textHeading">
                  Hikers in your party
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {plural(seatsLeft, 'seat')} left on this trip
                </ThemedText>
              </View>
              <Stepper
                value={party.length}
                min={1}
                max={maxParty}
                onChange={resize}
                label="hikers"
              />
            </View>
            <View style={[styles.hint, { backgroundColor: theme.surfaceLow }]}>
              <Icon name="information-outline" size={16} color="textSecondary" />
              <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                Up to {MAX_PARTY_SIZE} hikers per booking. Parks check every hiker, so we need each
                person&apos;s details for the permit.
              </ThemedText>
            </View>
          </Card>

          <SectionTitle icon="account-group-outline">Who&apos;s climbing</SectionTitle>
          {party.map((hiker, i) => (
            <View
              key={i}
              onLayout={(e) => {
                hikerY.current[i] = e.nativeEvent.layout.y;
              }}>
              <Card style={styles.hiker}>
                <View style={styles.spread}>
                  <View style={styles.row}>
                    <Avatar name={hiker.fullName || String(i + 1)} size={36} />
                    <ThemedText type="headlineSm" themeColor="textHeading">
                      {i === 0 ? 'You (booker)' : `Hiker ${i + 1}`}
                    </ThemedText>
                  </View>
                  {i > 0 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove hiker ${i + 1}`}
                      hitSlop={8}
                      onPress={() => setHikers(party.filter((_, j) => j !== i))}>
                      <ThemedText type="smallStrong" themeColor="accent">
                        Remove
                      </ThemedText>
                    </Pressable>
                  ) : null}
                </View>
                <Field
                  label="Full name (as on ID)"
                  value={hiker.fullName}
                  onChangeText={(v) => update(i, 'fullName', v)}
                  error={errors[i]?.fullName}
                  autoComplete={i === 0 ? 'name' : 'off'}
                />
                <DateField
                  label="Birthdate"
                  value={hiker.birthdate}
                  onChange={(v) => update(i, 'birthdate', v)}
                  error={errors[i]?.birthdate}
                  minimumDate={OLDEST_BIRTHDATE}
                  maximumDate={new Date()}
                />
                <Field
                  label="Mobile number (optional)"
                  placeholder="09171234567"
                  value={hiker.phone}
                  onChangeText={(v) => update(i, 'phone', v)}
                  error={errors[i]?.phone}
                  keyboardType="phone-pad"
                />
                <Field
                  label="Emergency contact"
                  value={hiker.emergencyContactName}
                  onChangeText={(v) => update(i, 'emergencyContactName', v)}
                  error={errors[i]?.emergencyContactName}
                />
                <Field
                  label="Emergency contact number"
                  placeholder="09171234567"
                  value={hiker.emergencyContactPhone}
                  onChangeText={(v) => update(i, 'emergencyContactPhone', v)}
                  keyboardType="phone-pad"
                  error={errors[i]?.emergencyContactPhone}
                />
              </Card>
            </View>
          ))}

          <View
            onLayout={(e) => {
              consentY.current = e.nativeEvent.layout.y;
            }}>
            <Card>
              <Checkbox checked={consent} onChange={setConsent}>
                <ThemedText type="small" themeColor="textSecondary">
                  I agree that AkyatPH and {trip.operator.name} may use these hikers&apos; names,
                  birthdates, contact details, and medical certificates to arrange this trip and its
                  permits, under the Data Privacy Act (RA 10173). Medical files are deleted{' '}
                  {MEDICAL_RETENTION_DAYS} days after the climb.
                </ThemedText>
              </Checkbox>
            </Card>
          </View>

          <Card style={styles.fare}>
            <View style={styles.spread}>
              <View style={styles.row}>
                <Icon name="receipt-text-outline" size={20} color="textHeading" />
                <ThemedText type="headlineSm" themeColor="textHeading">
                  Fare breakdown
                </ThemedText>
              </View>
              <ThemedText type="smallStrong" themeColor="accent">
                {plural(party.length, 'hiker')}
              </ThemedText>
            </View>
            <View style={styles.spread}>
              <ThemedText themeColor="textSecondary">
                {party.length} × {peso(trip.price_php)}
              </ThemedText>
              <ThemedText type="bodyStrong">{peso(total)}</ThemedText>
            </View>
            <View style={[styles.totalBox, { backgroundColor: theme.surfaceLow }]}>
              <View>
                <ThemedText type="bodyStrong" themeColor="textHeading">
                  Total due
                </ThemedText>
                <ThemedText type="small" themeColor="textMuted">
                  All fees included
                </ThemedText>
              </View>
              <CountUp
                value={total}
                format={peso}
                duration={450}
                type="metric"
                themeColor="accent"
              />
            </View>
          </Card>

          <Card tone="primary" style={styles.guarantee}>
            <Icon name="shield-check" size={28} color="primarySoft" />
            <View style={styles.flex}>
              <ThemedText type="bodyStrong" themeColor="onPrimary">
                Permit guarantee
              </ThemedText>
              <ThemedText type="small" style={styles.onPrimarySoft}>
                If the park rejects the trip&apos;s permit, the trip is cancelled and you get a full
                refund.
              </ThemedText>
            </View>
          </Card>

          {problem ? (
            <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
              {problem}
            </ThemedText>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <BottomBar>
        <View style={styles.flex}>
          <View style={styles.spread}>
            <View style={styles.row}>
              <Icon name="timer-sand" size={14} color="success" />
              <ThemedText type="small" themeColor="textSecondary">
                Seats held {HOLD_MINUTES} min while you pay
              </ThemedText>
            </View>
            <ThemedText type="smallStrong" themeColor="textSecondary">
              Total: {peso(total)}
            </ThemedText>
          </View>
          <Button
            label={`Hold ${plural(party.length, 'seat')} · ${peso(total)}`}
            variant="accent"
            iconRight="arrow-right"
            onPress={submit}
            busy={busy}
            disabled={seatsLeft <= 0}
            style={styles.cta}
          />
        </View>
      </BottomBar>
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
  container: { flex: 1, alignItems: 'center' },
  flexFull: { flex: 1, width: '100%', alignItems: 'center' },
  scroll: { width: '100%', maxWidth: MaxContentWidth },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: 170 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  centerText: { textAlign: 'center' },
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  steps: { gap: Spacing.two + 2 },
  progress: { height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { width: '50%', height: '100%', borderRadius: 3 },
  summary: { flexDirection: 'row', gap: Spacing.three, alignItems: 'center' },
  thumb: { width: 96, height: 96, borderRadius: Radius.md },
  thumbTag: {
    position: 'absolute',
    left: 6,
    bottom: 6,
    backgroundColor: 'rgba(1, 45, 29, 0.8)',
    borderRadius: Radius.full,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  white: { color: '#FFFFFF', fontSize: 9 },
  summaryText: { flex: 1, gap: 4 },
  hint: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.two + 2,
    marginTop: Spacing.one,
  },
  hiker: { gap: Spacing.three - 4 },
  fare: { gap: Spacing.three - 4 },
  totalBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: Radius.md,
    padding: Spacing.three - 4,
  },
  guarantee: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  onPrimarySoft: { color: 'rgba(255, 255, 255, 0.85)' },
  cta: { marginTop: Spacing.two },
});
