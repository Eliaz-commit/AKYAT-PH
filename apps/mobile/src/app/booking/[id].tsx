import { HOLD_MINUTES, MEDICAL_RETENTION_DAYS, type PermitStage } from '@akyatph/schemas';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { DrawnCheck, EASE_OUT, FadeInView, PopIn, haptic } from '@/components/motion';
import { StarPicker, Stars } from '@/components/stars';
import { BookingMark } from '@/components/nature-motion';
import { ThemedText } from '@/components/themed-text';
import { AltitudeChip, DifficultyBadge } from '@/components/trail-card';
import { TrailImage } from '@/components/trail-image';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  Icon,
  IconTile,
  Notice,
  type BadgeTone,
  type IconName,
} from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { BOOKING_STATUS, isActive } from '@/lib/booking-status';
import { confirm } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { countdown, dateRange, meetingTime, peso, plural, shortDate } from '@/lib/format';
import { uploadMedicalCertificate } from '@/lib/medical';
import { payForBooking, paymentsTestMode } from '@/lib/payments';
import { supabase } from '@/lib/supabase';

async function fetchBooking(id: string) {
  const booking = must(
    await supabase
      .from('bookings')
      .select(
        'id, reference, status, seats, total_php, hold_expires_at, cancel_reason, expedition:expeditions(id, title, start_date, end_date, meeting_point, meeting_at, inclusions, trail:trails(name, slug, masl, difficulty, photo_path), operator:operators(name, contact_phone, contact_email)), participants(id, full_name, is_booker, created_at, clearances(id, kind, status, note)), payments(status, provider, amount_php), review:reviews(rating, body, operator_reply, hidden_reason)',
      )
      .eq('id', id)
      .order('created_at', { referencedTable: 'participants' })
      .maybeSingle(),
  );
  if (!booking) return null;
  const [permit, testMode] = await Promise.all([
    supabase
      .from('permits')
      .select('stage, rejected_reason, cleared_at, permit_events(to_stage, created_at)')
      .eq('expedition_id', booking.expedition.id)
      .maybeSingle()
      .then(must),
    paymentsTestMode(),
  ]);
  return { booking, permit, testMode };
}

type Loaded = NonNullable<Awaited<ReturnType<typeof fetchBooking>>>;

export default function BookingScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, loading, refreshing, refresh, reload } = useLoader(id ?? null, () =>
    fetchBooking(id),
  );
  const expeditionId = data?.booking.expedition.id;
  // Set when the hiker pays on this screen, for a moment of "you're booked".
  const [justPaid, setJustPaid] = useState(false);

  // Live updates: payment confirmations, permit stages, and clearance reviews.
  const onChange = useEffectEvent(() => reload());
  useEffect(() => {
    if (!id || !expeditionId) return;
    const channel = supabase
      .channel(`booking-${id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings', filter: `id=eq.${id}` },
        () => onChange(),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'permits',
          filter: `expedition_id=eq.${expeditionId}`,
        },
        () => onChange(),
      )
      // RLS only sends this hiker's own clearances.
      .on('postgres_changes', { event: '*', schema: 'public', table: 'clearances' }, () =>
        onChange(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, expeditionId]);

  if (loading || error || !data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loading ? (
          <ActivityIndicator />
        ) : (
          <ThemedText themeColor="textSecondary">
            {error ? "This booking couldn't load. Go back and try again." : 'Booking not found.'}
          </ThemedText>
        )}
      </View>
    );
  }

  const { booking, permit, testMode } = data;
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: 'My booking',
          headerRight: () => (
            <View style={[styles.reference, { backgroundColor: theme.surface }]}>
              <ThemedText type="smallStrong" themeColor="textSecondary" selectable>
                {booking.reference}
              </ThemedText>
            </View>
          ),
        }}
      />
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        <Summary booking={booking} />
        {justPaid && booking.status === 'confirmed' ? <PaidCard /> : null}
        {booking.status === 'completed' ? (
          <ReviewCard
            bookingId={booking.id}
            operatorName={booking.expedition.operator.name}
            review={booking.review}
            onSaved={reload}
          />
        ) : null}
        {booking.status === 'held' ? (
          <HoldCard
            booking={booking}
            testMode={testMode}
            onPaid={(confirmed) => {
              // After a PayMongo checkout, "you're booked" shows once the webhook lands.
              if (confirmed) haptic.success();
              setJustPaid(true);
              reload();
            }}
          />
        ) : null}
        {/* A cancelled or refunded booking hides the live tracker, unless the permit's rejection caused it. */}
        {permit &&
        (permit.stage === 'rejected' ||
          ['confirmed', 'checked_in', 'completed'].includes(booking.status)) ? (
          <PermitTimeline permit={permit} />
        ) : null}
        <Group booking={booking} onChanged={reload} />
        <Essentials booking={booking} />
        <Payment booking={booking} />
        <Contact booking={booking} />
        {isActive(booking.status) ? (
          <CancelButton
            bookingId={booking.id}
            held={booking.status === 'held'}
            onCancelled={reload}
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

type Booking = Loaded['booking'];

const STATUS_ICON: Record<BadgeTone, IconName> = {
  success: 'check-circle-outline',
  warning: 'timer-sand',
  danger: 'close-circle-outline',
  accent: 'alert-outline',
  neutral: 'information-outline',
  dark: 'information-outline',
};

function Summary({ booking }: { booking: Booking }) {
  const status = BOOKING_STATUS[booking.status];
  const trip = booking.expedition;
  return (
    <Card style={styles.summary}>
      <TrailImage slug={trip.trail.slug} photo={trip.trail.photo_path} style={styles.hero}>
        <View style={styles.heroTop}>
          {/* Keyed by status, so a live change (paid, checked in) fades the new badge in. */}
          <FadeInView key={booking.status}>
            <Badge label={status.label} tone={status.tone} icon={STATUS_ICON[status.tone]} />
          </FadeInView>
        </View>
        <View style={styles.heroBottom}>
          <AltitudeChip value={trip.trail.masl} />
          <DifficultyBadge difficulty={trip.trail.difficulty} onPhoto />
        </View>
      </TrailImage>
      <View style={styles.summaryBody}>
        <ThemedText type="title" themeColor="textHeading">
          {trip.trail.name}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {trip.title}
        </ThemedText>
        <View style={styles.row}>
          <Icon name="calendar-blank-outline" size={16} color="textSecondary" />
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            {dateRange(trip.start_date, trip.end_date)} · {trip.operator.name}
          </ThemedText>
        </View>
        <Badge label="Verified operator" tone="success" icon="shield-check-outline" />
        {booking.cancel_reason && !isActive(booking.status) ? (
          <ThemedText type="small" themeColor="textSecondary">
            Reason: {booking.cancel_reason}
          </ThemedText>
        ) : null}
      </View>
    </Card>
  );
}

/** Shown once, right after paying here: a check that draws in and what happens next. */
function PaidCard() {
  return (
    <PopIn>
      <Card tone="primarySoft" style={styles.paid}>
        <BookingMark />
        <View style={styles.flex}>
          <ThemedText type="headlineSm" themeColor="onPrimarySoft">
            You&apos;re booked!
          </ThemedText>
          <ThemedText type="small" themeColor="onPrimarySoft">
            Your seats are paid for. The permit updates here as the operator files it.
          </ThemedText>
        </View>
      </Card>
    </PopIn>
  );
}

/** Rate the trip once it's over, or see and edit the rating. */
function ReviewCard({
  bookingId,
  operatorName,
  review,
  onSaved,
}: {
  bookingId: string;
  operatorName: string;
  review: Booking['review'];
  onSaved: () => void;
}) {
  const theme = useTheme();
  const [editing, setEditing] = useState(!review);
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [body, setBody] = useState(review?.body ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (review && !editing) {
    return (
      <Card style={styles.section}>
        <CardTitle
          icon="star-outline"
          title="Your review"
          right={
            <Button
              label="Edit"
              variant="link"
              size="sm"
              onPress={() => {
                setRating(review.rating);
                setBody(review.body ?? '');
                setEditing(true);
              }}
            />
          }
        />
        <Stars rating={review.rating} size={22} />
        {review.body ? <ThemedText>{review.body}</ThemedText> : null}
        {review.hidden_reason ? (
          <Notice icon="eye-off-outline" tone="warning">
            {`AkyatPH hid this review from other hikers: ${review.hidden_reason}`}
          </Notice>
        ) : null}
        {review.operator_reply ? (
          <View style={[styles.info, styles.reply, { backgroundColor: theme.surfaceLow }]}>
            <ThemedText type="smallStrong" themeColor="textHeading">
              Reply from {operatorName}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {review.operator_reply}
            </ThemedText>
          </View>
        ) : null}
      </Card>
    );
  }

  async function save() {
    if (rating < 1) {
      setProblem('Pick a rating from 1 to 5 stars.');
      return;
    }
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.rpc('submit_review', {
      p_booking_id: bookingId,
      p_rating: rating,
      p_body: body,
    });
    setBusy(false);
    if (error) {
      setProblem(errorMessage(error));
      return;
    }
    setEditing(false);
    onSaved();
  }

  return (
    <Card tone="warmBackground" style={[styles.hold, { borderColor: theme.warmBorder }]}>
      <ThemedText type="headline" themeColor="textHeading">
        How was your climb?
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        Your review helps other hikers choose. It shows your first name and last initial.
      </ThemedText>
      <StarPicker
        value={rating}
        onChange={(n) => {
          setRating(n);
          setProblem(null);
        }}
      />
      <Field
        label="What should other hikers know? (optional)"
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={2000}
        placeholder={`The guides, the pace, the camp, ${operatorName}'s organizing…`}
        style={styles.reviewInput}
      />
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
      <Button label={review ? 'Save review' : 'Post review'} onPress={save} busy={busy} />
      {review ? <Button label="Cancel" variant="link" onPress={() => setEditing(false)} /> : null}
    </Card>
  );
}

function useSecondsLeft(until: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!until) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  return until ? (new Date(until).getTime() - now) / 1000 : 0;
}

function HoldCard({
  booking,
  testMode,
  onPaid,
}: {
  booking: Booking;
  testMode: boolean;
  onPaid: (confirmed: boolean) => void;
}) {
  const theme = useTheme();
  const secondsLeft = useSecondsLeft(booking.hold_expires_at);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const lapsed = secondsLeft <= 0;

  async function pay() {
    setBusy(true);
    setProblem(null);
    try {
      onPaid(await payForBooking(booking.id));
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card tone="warmBackground" style={[styles.hold, { borderColor: theme.warmBorder }]}>
      {lapsed ? (
        <>
          <View style={styles.row}>
            <IconTile name="timer-off-outline" background="warm" size={40} />
            <View style={styles.flex}>
              <ThemedText type="headlineSm" themeColor="warmText">
                Your hold ran out
              </ThemedText>
              <ThemedText type="small" themeColor="warmText">
                The seats are going back on sale. Book again if there are still seats left.
              </ThemedText>
            </View>
          </View>
          <Button
            label="Back to the trail"
            variant="outline"
            onPress={() =>
              router.replace({
                pathname: '/trail/[slug]',
                params: { slug: booking.expedition.trail.slug },
              })
            }
          />
        </>
      ) : (
        <>
          <View style={styles.spread}>
            <ThemedText type="label" themeColor="warmText">
              STEP 2 OF 2 · PAYMENT
            </ThemedText>
            {testMode ? <Badge label="Test mode" /> : null}
          </View>
          <View style={styles.row}>
            <IconTile name="timer-sand" background="warm" size={44} />
            <View style={styles.flex}>
              <ThemedText type="small" themeColor="warmText">
                Seats held for
              </ThemedText>
              <ThemedText type="metric" themeColor="warmText" accessibilityLiveRegion="polite">
                {countdown(secondsLeft)}
              </ThemedText>
            </View>
          </View>
          <HoldBar secondsLeft={secondsLeft} />
          <ThemedText type="small" themeColor="warmText">
            Pay before the timer ends to confirm {plural(booking.seats, 'seat')}.
          </ThemedText>
          <Button
            label={`Pay ${peso(booking.total_php)}`}
            variant="accent"
            iconRight="arrow-right"
            onPress={pay}
            busy={busy}
          />
        </>
      )}
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
    </Card>
  );
}

/**
 * The hold draining away: green with time to spare, amber under 5 minutes, terracotta in the
 * last minute. It drains linearly, as a clock does; with Reduce Motion on it steps each second.
 */
function HoldBar({ secondsLeft }: { secondsLeft: number }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const fraction = Math.max(0, Math.min(1, secondsLeft / (HOLD_MINUTES * 60)));
  const left = useSharedValue(fraction);
  useEffect(() => {
    left.set(reduce ? fraction : withTiming(fraction, { duration: 1000, easing: Easing.linear }));
  }, [fraction, reduce, left]);
  const drain = useAnimatedStyle(() => ({ transform: [{ scaleX: left.get() }] }));
  const color = secondsLeft <= 60 ? theme.accent : secondsLeft <= 300 ? theme.warm : theme.primary;
  return (
    <View style={[styles.holdTrack, { backgroundColor: theme.warmBorder }]} aria-hidden>
      <Animated.View style={[styles.holdFill, { backgroundColor: color }, drain]} />
    </View>
  );
}

const PERMIT_STEPS: { stage: Exclude<PermitStage, 'rejected'>; title: string; detail: string }[] = [
  { stage: 'lgu_pending', title: 'LGU endorsement', detail: 'Municipal tourism office' },
  { stage: 'pamb_pending', title: 'PAMB permit', detail: 'Protected Area Management Board' },
  { stage: 'guide_pending', title: 'Guide assignment', detail: 'Accredited local guide' },
  { stage: 'cleared', title: 'Cleared to climb', detail: 'Every permit is in place' },
];

function CardTitle({ icon, title, right }: { icon: IconName; title: string; right?: ReactNode }) {
  return (
    <View style={styles.spread}>
      <View style={styles.row}>
        <Icon name={icon} size={22} color="textHeading" />
        <ThemedText type="headline" themeColor="textHeading">
          {title}
        </ThemedText>
      </View>
      {right}
    </View>
  );
}

function PermitTimeline({ permit }: { permit: NonNullable<Loaded['permit']> }) {
  const theme = useTheme();

  if (permit.stage === 'rejected') {
    return (
      <Notice icon="file-cancel-outline" tone="danger" title="Permit rejected">
        {`${permit.rejected_reason ?? 'The park did not approve this trip.'} The trip is cancelled and your payment is refunded in full.`}
      </Notice>
    );
  }

  const current = PERMIT_STEPS.findIndex((s) => s.stage === permit.stage);
  const cleared = permit.stage === 'cleared';
  // A step finishes when the permit moves to the next stage.
  const finishedOn = (i: number) => {
    if (i === PERMIT_STEPS.length - 1) return permit.cleared_at;
    const next = PERMIT_STEPS[i + 1].stage;
    return permit.permit_events.find((e) => e.to_stage === next)?.created_at ?? null;
  };

  return (
    <Card style={styles.section}>
      <CardTitle
        icon="clipboard-text-outline"
        title="Permit status"
        right={<Badge label="Live" tone="success" dot={theme.success} />}
      />
      <View>
        {PERMIT_STEPS.map((step, i) => {
          const done = cleared || i < current;
          const active = !cleared && i === current;
          const last = i === PERMIT_STEPS.length - 1;
          const date = done ? finishedOn(i) : null;
          return (
            <View key={step.stage} style={styles.step}>
              <View style={styles.rail}>
                {active ? <Halo /> : null}
                <View
                  style={[
                    styles.stepDot,
                    done && { backgroundColor: theme.primary, borderColor: theme.primary },
                    active && { backgroundColor: theme.accent, borderColor: theme.accent },
                    !done &&
                      !active && { backgroundColor: theme.card, borderColor: theme.borderStrong },
                  ]}>
                  {/* Keyed by state, so a stage moving live fades its new mark in. */}
                  <FadeInView key={done ? 'done' : active ? 'active' : 'pending'}>
                    {done ? (
                      <DrawnCheck size={22} delay={i * 140} />
                    ) : active ? (
                      <Icon name="timer-sand" size={18} color="onPrimary" />
                    ) : (
                      <View style={[styles.pendingDot, { backgroundColor: theme.borderStrong }]} />
                    )}
                  </FadeInView>
                </View>
                {!last ? <StepLine done={done} delay={i * 140 + 200} /> : null}
              </View>
              <View
                style={[
                  styles.stepBody,
                  active && [
                    styles.activeStep,
                    { backgroundColor: theme.warmBackground, borderColor: theme.warmBorder },
                  ],
                ]}>
                <View style={styles.spread}>
                  <ThemedText
                    type="bodyStrong"
                    themeColor={done || active ? 'textHeading' : 'textMuted'}>
                    {step.title}
                  </ThemedText>
                  <ThemedText
                    type={active ? 'label' : 'small'}
                    themeColor={active ? 'accent' : 'textMuted'}>
                    {date
                      ? shortDate(date)
                      : active
                        ? 'IN PROGRESS'
                        : last
                          ? 'Final'
                          : `Step ${i + 1}`}
                  </ThemedText>
                </View>
                <ThemedText type="small" themeColor={active ? 'warmText' : 'textMuted'}>
                  {step.detail}
                </ThemedText>
              </View>
            </View>
          );
        })}
      </View>
      <View style={[styles.info, { backgroundColor: theme.surfaceLow }]}>
        <Icon name="information-outline" size={18} color="primary" />
        <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
          This updates as the operator files your permit. If it&apos;s rejected, you get a full
          refund.
        </ThemedText>
      </View>
    </Card>
  );
}

/**
 * The rail between two permit steps. It fills downward in green when the step above is
 * done, so a stage that moves live visibly hands over to the next.
 */
function StepLine({ done, delay }: { done: boolean; delay: number }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const fill = useSharedValue(done && reduce ? 1 : 0);
  useEffect(() => {
    fill.set(
      !done ? 0 : reduce ? 1 : withDelay(delay, withTiming(1, { duration: 320, easing: EASE_OUT })),
    );
  }, [done, delay, reduce, fill]);
  const grow = useAnimatedStyle(() => ({ transform: [{ scaleY: fill.get() }] }));
  return (
    <View style={[styles.stepLine, { backgroundColor: theme.border }]}>
      <Animated.View style={[styles.stepLineFill, { backgroundColor: theme.primary }, grow]} />
    </View>
  );
}

/** A soft ring breathing out from the step in progress: this one is being worked on now. */
function Halo() {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    pulse.set(withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.ease) }), -1));
  }, [pulse, reduce]);
  const ring = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - pulse.get()),
    transform: [{ scale: 1 + 0.5 * pulse.get() }],
  }));
  if (reduce) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.halo, { backgroundColor: theme.accentBright }, ring]}
    />
  );
}

const CLEARANCE: Record<
  'missing' | 'submitted' | 'verified' | 'rejected',
  { label: string; tone: BadgeTone; icon: IconName }
> = {
  missing: { label: 'Missing', tone: 'accent', icon: 'alert-outline' },
  submitted: { label: 'Under review', tone: 'warning', icon: 'timer-sand' },
  verified: { label: 'Medical clearance verified', tone: 'success', icon: 'check-circle-outline' },
  rejected: { label: 'Rejected', tone: 'danger', icon: 'close-circle-outline' },
};

function Group({ booking, onChanged }: { booking: Booking; onChanged: () => void }) {
  const theme = useTheme();
  const [uploading, setUploading] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const canUpload = isActive(booking.status);

  async function upload(participantId: string) {
    setUploading(participantId);
    setProblem(null);
    try {
      if (await uploadMedicalCertificate(booking.id, participantId)) onChanged();
    } catch (e) {
      setProblem(errorMessage(e, "The certificate didn't upload. Try again."));
    } finally {
      setUploading(null);
    }
  }

  return (
    <Card style={styles.section}>
      <CardTitle
        icon="account-group-outline"
        title={`Your group (${booking.participants.length})`}
      />
      {booking.participants.map((p) => {
        const medical = p.clearances.find((c) => c.kind === 'medical');
        const others = p.clearances.filter((c) => c.kind !== 'medical');
        const status = medical?.status ?? 'missing';
        const state = CLEARANCE[status];
        const needsFile = status === 'missing' || status === 'rejected';
        return (
          <View
            key={p.id}
            style={[
              styles.member,
              {
                borderColor: needsFile ? theme.accentSoft : theme.border,
                backgroundColor: needsFile ? theme.accentTint : theme.card,
              },
            ]}>
            <View style={styles.row}>
              <Avatar name={p.full_name} size={44} tone={needsFile ? 'accent' : 'primary'} />
              <View style={styles.flex}>
                <ThemedText type="bodyStrong" themeColor="textHeading">
                  {p.full_name}
                  {p.is_booker ? (
                    <ThemedText type="small" themeColor="textMuted">
                      {'  '}(you)
                    </ThemedText>
                  ) : null}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {p.is_booker ? 'Primary booker' : 'Hiker'}
                </ThemedText>
              </View>
              {status !== 'verified' ? (
                <Badge label={state.label} tone={state.tone} icon={state.icon} />
              ) : null}
            </View>
            {status === 'verified' ? (
              <Badge label={state.label} tone="success" icon={state.icon} />
            ) : null}
            {status === 'rejected' && medical?.note ? (
              <ThemedText type="small" themeColor="danger">
                {medical.note}
              </ThemedText>
            ) : null}
            {others.length ? (
              <ThemedText type="small" themeColor="textMuted">
                {others
                  .map(
                    (c) =>
                      `${c.kind === 'fees' ? 'Park fees' : 'Orientation'}: ${c.status === 'verified' ? 'done' : 'pending'}`,
                  )
                  .join(' · ')}
              </ThemedText>
            ) : null}
            {canUpload && needsFile ? (
              <Button
                label="Upload medical certificate"
                variant="danger"
                size="sm"
                icon="file-upload-outline"
                busy={uploading === p.id}
                disabled={uploading !== null && uploading !== p.id}
                onPress={() => upload(p.id)}
              />
            ) : null}
          </View>
        );
      })}
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
      <View style={styles.row}>
        <Icon name="lock-outline" size={14} color="textMuted" />
        <ThemedText type="small" themeColor="textMuted" style={styles.flex}>
          Medical files are private to you and your operator, and deleted {MEDICAL_RETENTION_DAYS}{' '}
          days after your climb.
        </ThemedText>
      </View>
    </Card>
  );
}

function Essentials({ booking }: { booking: Booking }) {
  const theme = useTheme();
  const trip = booking.expedition;
  return (
    <Card style={styles.section}>
      <CardTitle icon="bag-personal-outline" title="Trip essentials" />
      <View style={[styles.meeting, { borderColor: theme.border }]}>
        <View style={styles.flex}>
          {trip.meeting_point ? (
            <>
              <ThemedText type="bodyStrong" themeColor="textHeading">
                {trip.meeting_point}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {trip.meeting_at ? `Assembly ${meetingTime(trip.meeting_at)}` : 'Assembly point'}
              </ThemedText>
            </>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              The operator will confirm the meeting point.
            </ThemedText>
          )}
        </View>
        {trip.meeting_point ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${trip.meeting_point} in maps`}
            onPress={() =>
              Linking.openURL(
                `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trip.meeting_point!)}`,
              )
            }
            style={({ pressed }) => [
              styles.mapButton,
              { backgroundColor: theme.primary },
              pressed && styles.pressed,
            ]}>
            <Icon name="directions" size={20} color="onPrimary" />
          </Pressable>
        ) : null}
      </View>
      {trip.inclusions.length ? (
        <>
          <ThemedText type="label" themeColor="textHeading" style={styles.subhead}>
            INCLUDED IN YOUR TRIP
          </ThemedText>
          <View style={styles.grid}>
            {trip.inclusions.map((item) => (
              <View
                key={item}
                style={[
                  styles.gridItem,
                  { borderColor: theme.border, backgroundColor: theme.surfaceLow },
                ]}>
                <Icon name="checkbox-marked-outline" size={18} color="primary" />
                <ThemedText type="smallStrong" style={styles.flex}>
                  {item}
                </ThemedText>
              </View>
            ))}
          </View>
        </>
      ) : null}
    </Card>
  );
}

function Payment({ booking }: { booking: Booking }) {
  const paid = booking.payments.find((p) => p.status === 'succeeded');
  const refunded = booking.payments.find((p) => p.status === 'refunded');
  // A PayMongo payment stays paid until its refund lands, days after a cancellation.
  const refunding = paid && (booking.status === 'cancelled' || booking.status === 'expired');
  const testMode = booking.payments.some((p) => p.provider === 'mock');
  return (
    <Card style={styles.payment}>
      <IconTile name="cash-multiple" background="primarySoft" color="primary" size={48} />
      <View style={styles.flex}>
        <View style={styles.row}>
          <ThemedText type="price" themeColor="textHeading">
            {peso(booking.total_php)}
          </ThemedText>
          {paid && !refunding ? (
            <View style={styles.row}>
              <Icon name="check-circle-outline" size={16} color="success" />
              <ThemedText type="smallStrong" themeColor="success">
                Paid
              </ThemedText>
            </View>
          ) : null}
          {refunding ? (
            <ThemedText type="smallStrong" themeColor="textMuted">
              Refund on the way
            </ThemedText>
          ) : null}
          {refunded ? (
            <ThemedText type="smallStrong" themeColor="textMuted">
              Refunded
            </ThemedText>
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {plural(booking.seats, 'hiker')}, all fees included
        </ThemedText>
      </View>
      {testMode ? <Badge label="Test mode" /> : null}
    </Card>
  );
}

function Contact({ booking }: { booking: Booking }) {
  const { contact_phone: phone, contact_email: email, name } = booking.expedition.operator;
  if (!phone && !email) return null;
  return (
    <View style={styles.contact}>
      {phone ? (
        <Button
          label="Contact operator"
          icon="phone-outline"
          onPress={() => Linking.openURL(`tel:${phone}`)}
        />
      ) : null}
      {email ? (
        <ThemedText
          type="smallStrong"
          themeColor="success"
          accessibilityRole="link"
          accessibilityLabel={`Email ${name}`}
          onPress={() =>
            Linking.openURL(`mailto:${email}?subject=${encodeURIComponent(booking.reference)}`)
          }
          style={styles.centerText}>
          Email {email}
        </ThemedText>
      ) : null}
    </View>
  );
}

function CancelButton({
  bookingId,
  held,
  onCancelled,
}: {
  bookingId: string;
  held: boolean;
  onCancelled: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function cancel() {
    const ok = await confirm(
      'Cancel this booking?',
      held
        ? 'Your held seats go back on sale.'
        : 'Your seats go back on sale and your payment is refunded in full.',
      'Cancel booking',
    );
    if (!ok) return;
    setBusy(true);
    setProblem(null);
    const { error } = await supabase.rpc('cancel_booking', {
      p_booking_id: bookingId,
      p_reason: 'Cancelled by the hiker',
    });
    setBusy(false);
    if (error) setProblem(errorMessage(error));
    else onCancelled();
  }

  return (
    <>
      <Button label="Cancel booking" variant="link" onPress={cancel} busy={busy} />
      {problem ? (
        <ThemedText
          type="smallStrong"
          themeColor="danger"
          accessibilityLiveRegion="polite"
          style={styles.centerText}>
          {problem}
        </ThemedText>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  scroll: { width: '100%', maxWidth: MaxContentWidth },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  centerText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  spread: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
  reference: { borderRadius: Radius.full, paddingHorizontal: 12, paddingVertical: 5 },
  summary: { padding: 0, gap: 0, overflow: 'hidden' },
  hero: { height: 190 },
  heroTop: { flexDirection: 'row', justifyContent: 'flex-end', padding: Spacing.three - 4 },
  heroBottom: {
    position: 'absolute',
    left: Spacing.three - 4,
    bottom: Spacing.three - 4,
    flexDirection: 'row',
    gap: Spacing.two,
  },
  summaryBody: { padding: Spacing.three, gap: Spacing.two },
  hold: { borderWidth: 1, gap: Spacing.three - 4 },
  holdTrack: { height: 6, borderRadius: Radius.full, overflow: 'hidden' },
  holdFill: { height: '100%', width: '100%', transformOrigin: 'left' },
  section: { gap: Spacing.three },
  step: { flexDirection: 'row', gap: Spacing.three - 4 },
  rail: { alignItems: 'center', width: 40 },
  stepDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingDot: { width: 10, height: 10, borderRadius: 5 },
  stepLine: { width: 3, flex: 1, minHeight: 16, borderRadius: 2, overflow: 'hidden' },
  stepLineFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    transformOrigin: 'top',
  },
  halo: { position: 'absolute', top: 0, width: 40, height: 40, borderRadius: 20 },
  paid: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  stepBody: { flex: 1, gap: 2, paddingTop: 8, paddingBottom: Spacing.three },
  activeStep: {
    borderWidth: 1,
    borderRadius: Radius.md,
    padding: Spacing.three - 4,
    paddingTop: Spacing.three - 4,
    marginBottom: Spacing.three - 4,
  },
  info: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderRadius: Radius.md,
    padding: Spacing.three - 4,
  },
  reply: { flexDirection: 'column', gap: 2 },
  reviewInput: { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' },
  member: {
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.three - 4,
    gap: Spacing.three - 4,
  },
  meeting: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    borderWidth: 1,
    borderRadius: Radius.lg,
    padding: Spacing.three - 4,
  },
  mapButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subhead: { marginTop: Spacing.one },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  gridItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.three - 4,
    width: '48.5%',
    flexGrow: 1,
  },
  payment: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  contact: { gap: Spacing.three - 4, marginTop: Spacing.two },
});
