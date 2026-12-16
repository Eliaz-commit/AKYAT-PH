import { manilaToday, signInSchema, signUpSchema } from '@akyatph/schemas';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleButton } from '@/components/google-button';
import {
  EnterItem,
  BookmarkButton,
  PressableScale,
  Segments,
  Skeleton,
  PopIn,
  useMotionProgress,
} from '@/components/motion';
import { BadgeBloom, TrailCompanion } from '@/components/nature-motion';
import { NotificationBell } from '@/components/notification-bell';
import { ClimbStats, ProfileCard, ProfileLandscape } from '@/components/profile-parts';
import { ThemedText } from '@/components/themed-text';
import { masl, place, TrailLink } from '@/components/trail-card';
import { TrailImage } from '@/components/trail-image';
import { AppHeader, Button, Field, Icon, LoadError, Notice } from '@/components/ui';
import {
  BottomTabInset,
  Colors,
  MaxContentWidth,
  PageGutter,
  Radius,
  Spacing,
} from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { GOOGLE_ENABLED, signInWithGoogle } from '@/lib/auth';
import { BOOKING_STATUS } from '@/lib/booking-status';
import { authErrorMessage, errorMessage } from '@/lib/errors';
import { badgeProgress, climbTotals } from '@/lib/badges';
import { dateRange, daysBetween, monthYear, plural } from '@/lib/format';
import { useSavedTrails } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function AccountScreen() {
  const theme = useTheme();
  const { session, loading } = useSession();
  // Set by the delete-account screen on its way out.
  const { deleted } = useLocalSearchParams<{ deleted?: string }>();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}>
          {loading ? (
            <ActivityIndicator style={styles.loading} />
          ) : session ? (
            <Profile userId={session.user.id} email={session.user.email ?? ''} />
          ) : (
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <ProfileLandscape />
              {deleted === '1' ? (
                <Notice icon="check-circle-outline" title="Your account is deleted">
                  Thanks for hiking with AkyatPH.
                </Notice>
              ) : null}
              <AuthForm />
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

async function fetchProfile(userId: string) {
  const [profile, bookings, saved] = await Promise.all([
    supabase
      .from('profiles')
      .select('full_name, phone, emergency_contact_name, emergency_contact_phone, created_at')
      .eq('id', userId)
      .maybeSingle()
      .then(must),
    // RLS returns only this hiker's bookings and saved trails.
    supabase
      .from('bookings')
      .select(
        'id, status, seats, expedition:expeditions(start_date, end_date, trail:trails(name, slug, mountain, region, masl, difficulty, province, municipality, elevation_profile, photo_path))',
      )
      .order('created_at', { ascending: false })
      .then(must),
    supabase
      .from('saved_trails')
      .select('trail:trails(id, slug, name, masl, province, municipality, photo_path)')
      .order('created_at', { ascending: false })
      .then(must),
  ]);
  return { profile, bookings: bookings ?? [], saved: (saved ?? []).map((s) => s.trail) };
}

type Loaded = Awaited<ReturnType<typeof fetchProfile>>;
type Trip = Loaded['bookings'][number];
type SavedTrail = Loaded['saved'][number];
type ListKey = 'saved' | 'hikes' | 'badges';

function ProfileHeader() {
  return (
    <AppHeader
      screen="Profile"
      right={
        <View style={styles.row}>
          <NotificationBell />
          <Pressable
            accessibilityRole="link"
            accessibilityLabel="Settings"
            onPress={() => router.push('/settings')}
            style={({ pressed }) => [styles.settings, pressed && styles.pressed]}>
            <Icon name="cog-outline" size={24} color="textHeading" />
          </Pressable>
        </View>
      }
    />
  );
}

function Profile({ userId, email }: { userId: string; email: string }) {
  const saved = useSavedTrails();
  const loader = useLoader(userId, () => fetchProfile(userId));
  const [list, setList] = useState<ListKey>('saved');
  const [badgeId, setBadgeId] = useState<string | null>(null);
  // Come back from a booking to up-to-date trips.
  const { reload } = loader;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  // A bookmark tapped anywhere in the app changes the Saved list.
  useEffect(() => {
    if (saved.version) reload();
  }, [saved.version, reload]);

  if (!loader.data) {
    return loader.error ? (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={loader.refreshing} onRefresh={loader.refresh} />
        }>
        <ProfileHeader />
        <LoadError onRetry={loader.refresh}>Your profile couldn&apos;t load.</LoadError>
      </ScrollView>
    ) : (
      <View style={styles.content}>
        <ProfileHeader />
        <Skeleton style={styles.skeletonCard} />
        <Skeleton style={styles.skeletonBand} />
        <Skeleton style={styles.skeletonShelf} />
      </View>
    );
  }

  const { profile, bookings } = loader.data;
  const name = profile?.full_name?.trim() || email.split('@')[0] || 'Hiker';
  const today = manilaToday();
  const ready =
    !!profile?.phone && !!profile.emergency_contact_name && !!profile.emergency_contact_phone;
  const upcoming = bookings
    .filter(
      (b) =>
        (b.status === 'held' || b.status === 'confirmed' || b.status === 'checked_in') &&
        b.expedition.end_date >= today,
    )
    .sort((a, b) => a.expedition.start_date.localeCompare(b.expedition.start_date));
  const completed = bookings
    .filter((b) => b.status === 'completed')
    .sort((a, b) => b.expedition.start_date.localeCompare(a.expedition.start_date));
  // Bookmarks change at once; the list follows them without waiting for a refetch.
  const savedTrails = saved.ready
    ? loader.data.saved.filter((t) => saved.ids.has(t.id))
    : loader.data.saved;
  const summits = new Set(completed.map((b) => b.expedition.trail.slug)).size;
  const totals = climbTotals(completed.map((b) => b.expedition.trail.elevation_profile));
  const badges = badgeProgress(
    completed.map(({ expedition: e }) => ({
      slug: e.trail.slug,
      mountain: e.trail.mountain,
      region: e.trail.region,
      masl: e.trail.masl,
      difficulty: e.trail.difficulty,
      days: daysBetween(e.start_date, e.end_date) + 1,
    })),
  );
  const selected = badges.find((b) => b.earned && b.id === badgeId);
  const earned = badges.filter((b) => b.earned).length;
  const lists: { key: ListKey; label: string }[] = [
    { key: 'saved', label: 'Saved' },
    { key: 'hikes', label: 'Hikes' },
    { key: 'badges', label: 'Badges' },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loader.refreshing} onRefresh={loader.refresh} />}>
      <ProfileHeader />

      <View>
        <ProfileCard name={name} since={profile?.created_at ? monthYear(profile.created_at) : null}>
          <Pressable
            accessibilityRole="link"
            hitSlop={4}
            onPress={() => router.push('/settings/personal')}
            style={({ pressed }) => [styles.edit, pressed && styles.pressed]}>
            <Icon name="pencil-outline" color="primary" size={15} />
            <ThemedText type="smallStrong" themeColor="primary">
              Edit profile
            </ThemedText>
          </Pressable>
        </ProfileCard>
        <ClimbStats summits={summits} distance={totals.distance} gain={totals.gain} />
        {!ready ? (
          <Pressable
            accessibilityRole="link"
            style={styles.reminder}
            onPress={() => router.push('/settings/personal')}>
            <Icon name="card-account-details-outline" color="primary" size={20} />
            <ThemedText type="smallStrong" themeColor="primary" style={styles.flex}>
              Add contact details for hikes
            </ThemedText>
            <Icon name="chevron-right" color="primary" size={18} />
          </Pressable>
        ) : null}
        <Segments options={lists} value={list} onChange={setList} />
      </View>

      {list === 'saved' ? (
        savedTrails.length ? (
          savedTrails.map((trail, i) => (
            <EnterItem key={`saved-${trail.id}`} index={i}>
              <SavedRow trail={trail} onUnsave={() => saved.toggle(trail.id)} />
            </EnterItem>
          ))
        ) : (
          <EmptyList title="No saved trails yet" body="Tap a trail’s bookmark to save it here." />
        )
      ) : list === 'hikes' ? (
        upcoming.length || completed.length ? (
          <>
            <HikeList title="Upcoming" trips={upcoming} />
            <HikeList title="Completed" trips={completed} />
          </>
        ) : (
          <EmptyList title="No hikes yet" body="Your upcoming and past hikes will appear here." />
        )
      ) : (
        <View>
          <ThemedText type="smallStrong" themeColor="textSecondary">
            {earned} of {badges.length} badges earned
          </ThemedText>
          {badges.map((b, index) => (
            <Pressable
              key={b.id}
              disabled={!b.earned}
              accessibilityRole={b.earned ? 'button' : undefined}
              accessibilityLabel={b.earned ? b.name + '. Earned. ' + b.goal : undefined}
              onPress={() => setBadgeId(b.id)}
              style={({ pressed }) => [styles.badgeRow, pressed && styles.pressed]}>
              <PopIn
                delay={index * 40}
                style={[
                  styles.medal,
                  { backgroundColor: b.earned ? Colors.primarySoft : Colors.surfaceLow },
                ]}>
                <Icon name={b.icon} size={23} color={b.earned ? 'primary' : 'textMuted'} />
              </PopIn>
              <View style={styles.savedText}>
                <ThemedText type="bodyStrong">{b.name}</ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {b.goal}
                </ThemedText>
                {!b.earned && b.need > 1 ? <BadgeProgress fraction={b.have / b.need} /> : null}
              </View>
              {b.earned ? (
                <View style={styles.earned}>
                  <Icon name="check-circle" size={21} color="primary" />
                  <Icon name="chevron-right" size={18} color="textMuted" />
                </View>
              ) : (
                <ThemedText type="smallStrong" themeColor="textMuted">
                  {b.have}/{b.need}
                </ThemedText>
              )}
            </Pressable>
          ))}
          {selected ? <BadgeDetails badge={selected} close={() => setBadgeId(null)} /> : null}
        </View>
      )}
    </ScrollView>
  );
}

function BadgeDetails({
  badge,
  close,
}: {
  badge: ReturnType<typeof badgeProgress>[number];
  close: () => void;
}) {
  return (
    <Modal transparent visible onRequestClose={close} animationType="fade">
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
        <View style={styles.reward} accessibilityViewIsModal>
          <BadgeBloom />
          <ThemedText type="smallStrong" themeColor="primary">
            Badge earned
          </ThemedText>
          <ThemedText type="headline" accessibilityRole="header" style={styles.centerText}>
            {badge.name}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            {badge.goal}
          </ThemedText>
          <Button label="Done" onPress={close} style={{ alignSelf: 'stretch' }} />
        </View>
      </View>
    </Modal>
  );
}

function BadgeProgress({ fraction }: { fraction: number }) {
  const progress = useMotionProgress(fraction, 650, 120);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: progress.get() }] }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fill, fill]} />
    </View>
  );
}

/** A saved trail: photo, place, and height, with the bookmark to unsave it. */
function SavedRow({ trail, onUnsave }: { trail: SavedTrail; onUnsave: () => void }) {
  return (
    <View style={styles.savedRow}>
      <TrailLink
        slug={trail.slug}
        style={styles.savedLink}
        accessibilityLabel={trail.name + ', ' + place(trail)}>
        <TrailImage slug={trail.slug} photo={trail.photo_path} style={styles.savedThumb} />
        <View style={styles.savedText}>
          <ThemedText type="headlineSm" themeColor="textHeading">
            {trail.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {place(trail)}
          </ThemedText>
          <ThemedText type="small" themeColor="textMuted">
            {trail.masl.toLocaleString('en-PH')} m
          </ThemedText>
        </View>
      </TrailLink>
      <BookmarkButton saved onPress={onUnsave} label={`Remove ${trail.name} from saved`} />
    </View>
  );
}

function EmptyList({ title, body }: { title: string; body: string }) {
  const compact = useWindowDimensions().height < 760;
  return (
    <View style={[styles.empty, compact && styles.compactEmpty]}>
      <TrailCompanion />
      <ThemedText type="headlineSm" themeColor="textHeading">
        {title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
        {body}
      </ThemedText>
      <Button
        size={compact ? 'sm' : 'md'}
        label="Find a climb"
        onPress={() => router.navigate('/')}
      />
    </View>
  );
}

function HikeList({ title, trips }: { title: string; trips: Trip[] }) {
  if (!trips.length) return null;
  return (
    <View style={styles.section}>
      <ThemedText type="headlineSm">{title}</ThemedText>
      {trips.map(({ id, status, seats, expedition: { start_date, end_date, trail } }) => (
        <PressableScale
          key={id}
          accessibilityRole="link"
          onPress={() => router.push({ pathname: '/booking/[id]', params: { id } })}
          style={styles.hike}>
          <TrailImage slug={trail.slug} photo={trail.photo_path} style={styles.savedThumb} />
          <View style={styles.savedText}>
            <ThemedText type="bodyStrong">{trail.name}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {dateRange(start_date, end_date)}
            </ThemedText>
            <ThemedText type="small" themeColor={status === 'held' ? 'warmText' : 'primary'}>
              {status === 'completed' ? masl(trail.masl) : BOOKING_STATUS[status].label} ·{' '}
              {plural(seats, 'hiker')}
            </ThemedText>
          </View>
          <Icon name="chevron-right" size={22} color="textMuted" />
        </PressableScale>
      ))}
    </View>
  );
}

function AuthForm() {
  const theme = useTheme();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  async function google() {
    setError(null);
    setNotice(null);
    setGoogleBusy(true);
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(errorMessage(e, "Google sign-in didn't finish. Try again, or use your email."));
    } finally {
      setGoogleBusy(false);
    }
  }

  async function submit() {
    setError(null);
    setFieldErrors({});
    setNotice(null);
    const parsed =
      mode === 'sign-in'
        ? signInSchema.safeParse({ email, password })
        : signUpSchema.safeParse({ email, password, fullName });
    if (!parsed.success) {
      // Each field shows its own first problem, under that field.
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setFieldErrors(next);
      return;
    }

    setBusy(true);
    if (mode === 'sign-in') {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) setError(authErrorMessage(authError));
    } else {
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (authError) setError(authErrorMessage(authError));
      else if (!data.session) setNotice('Check your email for a link to finish signing up.');
    }
    setBusy(false);
  }

  return (
    <View style={styles.section}>
      <View style={styles.welcome}>
        <ThemedText type="display" themeColor="textHeading" style={styles.centerText}>
          {mode === 'sign-in' ? 'Welcome back' : 'Join AkyatPH'}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {mode === 'sign-in'
            ? 'Sign in to book climbs and track your permits.'
            : 'Book guided climbs with verified operators. We handle the permits.'}
        </ThemedText>
      </View>

      <View style={styles.form}>
        {GOOGLE_ENABLED ? (
          <>
            <GoogleButton onPress={google} busy={googleBusy} />
            <View style={styles.divider}>
              <View style={[styles.rule, { backgroundColor: theme.border }]} />
              <ThemedText type="smallStrong" themeColor="textMuted">
                or with email
              </ThemedText>
              <View style={[styles.rule, { backgroundColor: theme.border }]} />
            </View>
          </>
        ) : null}
        {mode === 'sign-up' && (
          <Field
            label="Full name"
            placeholder="Juan dela Cruz"
            autoComplete="name"
            value={fullName}
            onChangeText={setFullName}
            error={fieldErrors.fullName}
          />
        )}
        <Field
          label="Email"
          placeholder="you@example.com"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          error={fieldErrors.email}
        />
        <Field
          label="Password"
          placeholder="8+ characters"
          autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          error={fieldErrors.password}
        />
        {mode === 'sign-up' && !fieldErrors.password ? (
          <ThemedText type="small" themeColor="textMuted" style={styles.passwordRule}>
            At least 8 characters
          </ThemedText>
        ) : null}
        {mode === 'sign-in' ? (
          <ThemedText
            type="smallStrong"
            themeColor="primary"
            accessibilityRole="link"
            onPress={() =>
              router.push({ pathname: '/reset-password', params: { email: email.trim() } })
            }
            style={styles.forgot}>
            Forgot password?
          </ThemedText>
        ) : null}

        {error && (
          <ThemedText type="smallStrong" themeColor="danger">
            {error}
          </ThemedText>
        )}
        {notice && (
          <ThemedText type="smallStrong" themeColor="primary">
            {notice}
          </ThemedText>
        )}

        <Button
          label={mode === 'sign-in' ? 'Sign in' : 'Create account'}
          onPress={submit}
          busy={busy}
        />
      </View>

      <Pressable
        accessibilityRole="button"
        hitSlop={14}
        onPress={() => {
          setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
          setError(null);
          setFieldErrors({});
          setNotice(null);
        }}>
        <ThemedText type="smallStrong" themeColor="primary" style={styles.centerText}>
          {mode === 'sign-in' ? 'New here? Create an account' : 'Have an account? Sign in'}
        </ThemedText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: { flex: 1, maxWidth: MaxContentWidth },
  flex: { flex: 1 },
  loading: { marginTop: Spacing.six },
  content: {
    paddingHorizontal: PageGutter,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  pressed: { opacity: 0.85 },
  centerText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  section: { gap: Spacing.three },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  savedLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  savedThumb: { width: 72, height: 72, borderRadius: Radius.md },
  savedText: { flex: 1, gap: 3 },
  skeletonCard: { height: 300 },
  skeletonBand: { height: 120 },
  skeletonShelf: { height: 130 },
  form: { gap: Spacing.three },
  settings: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  edit: { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 36 },
  reminder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: Colors.surfaceLow,
    marginBottom: 8,
  },
  earned: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(16,45,36,0.32)',
  },
  reward: {
    width: '100%',
    maxWidth: MaxContentWidth,
    padding: PageGutter,
    paddingBottom: 42,
    gap: 12,
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.border,
  },
  track: {
    height: 3,
    marginTop: 5,
    borderRadius: 3,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceHigh,
  },
  fill: { flex: 1, backgroundColor: Colors.primary, transformOrigin: 'left' },
  medal: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hike: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  compactEmpty: { gap: 8, paddingVertical: 4 },
  empty: { alignItems: 'center', gap: Spacing.three - 4, paddingVertical: Spacing.four },
  welcome: { alignItems: 'center', gap: Spacing.two },
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  passwordRule: { marginTop: -Spacing.two },
  // Padding gives a 48 dp touch area; the negative margins keep the link where it was.
  forgot: {
    alignSelf: 'flex-end',
    paddingVertical: 14,
    marginTop: -Spacing.one - 14,
    marginBottom: -14,
  },
});
