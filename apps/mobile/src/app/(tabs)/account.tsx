import { profileInputSchema, signInSchema, signUpSchema } from '@akyatph/schemas';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GoogleButton } from '@/components/google-button';
import { PressableScale } from '@/components/motion';
import { NotificationBell } from '@/components/notification-bell';
import { ThemedText } from '@/components/themed-text';
import { DifficultyBadge, masl, place } from '@/components/trail-card';
import { TrailImage } from '@/components/trail-image';
import {
  AppHeader,
  Avatar,
  Badge,
  Button,
  Card,
  Field,
  Icon,
  IconTile,
  Notice,
  type IconName,
} from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { GOOGLE_ENABLED, signInWithGoogle } from '@/lib/auth';
import { BOOKING_STATUS } from '@/lib/booking-status';
import { errorMessage } from '@/lib/errors';
import { formatDate, monthYear, plural, tripLength } from '@/lib/format';
import { fetchGuideRecords } from '@/lib/guide';
import { useUnreadNotifications } from '@/lib/notifications';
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
              <AppHeader screen="Profile" />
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
  const [profile, bookings] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'full_name, phone, emergency_contact_name, emergency_contact_phone, email_notifications, created_at',
      )
      .eq('id', userId)
      .maybeSingle()
      .then(must),
    // RLS returns only this hiker's bookings.
    supabase
      .from('bookings')
      .select(
        'id, status, seats, expedition:expeditions(title, start_date, end_date, trail:trails(name, slug, masl, difficulty, province, municipality))',
      )
      .order('created_at', { ascending: false })
      .then(must),
  ]);
  return { profile, bookings: bookings ?? [] };
}

type Trip = Awaited<ReturnType<typeof fetchProfile>>['bookings'][number];

type ProfileFields = {
  full_name: string;
  phone: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

function Profile({ userId, email }: { userId: string; email: string }) {
  const theme = useTheme();
  const loader = useLoader(userId, () => fetchProfile(userId));
  const [list, setList] = useState<'upcoming' | 'completed'>('upcoming');
  const [form, setForm] = useState<ProfileFields | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  // Come back from a booking to up-to-date trips.
  const { reload } = loader;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (!loader.data) {
    return loader.error ? (
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={loader.refreshing} onRefresh={loader.refresh} />
        }>
        <AppHeader screen="Profile" right={<NotificationBell />} />
        <ThemedText themeColor="textSecondary">
          Your profile couldn&apos;t load. Pull down to try again.
        </ThemedText>
      </ScrollView>
    ) : (
      <ActivityIndicator style={styles.loading} />
    );
  }

  const { profile, bookings } = loader.data;
  const name = profile?.full_name || email;
  const ready =
    !!profile?.phone && !!profile.emergency_contact_name && !!profile.emergency_contact_phone;
  const upcoming = bookings
    .filter((b) => b.status === 'held' || b.status === 'confirmed' || b.status === 'checked_in')
    .sort((a, b) => a.expedition.start_date.localeCompare(b.expedition.start_date));
  const completed = bookings.filter((b) => b.status === 'completed');
  const summits = new Set(completed.map((b) => b.expedition.trail.slug)).size;
  const highest = completed.length
    ? Math.max(...completed.map((b) => b.expedition.trail.masl))
    : null;
  const shown = list === 'upcoming' ? upcoming : completed;

  const edit = () => {
    setMessage(null);
    setForm(
      form
        ? null
        : {
            full_name: profile?.full_name ?? '',
            phone: profile?.phone ?? '',
            emergency_contact_name: profile?.emergency_contact_name ?? '',
            emergency_contact_phone: profile?.emergency_contact_phone ?? '',
          },
    );
  };

  const set = (field: keyof ProfileFields) => (value: string) => {
    setForm((f) => (f ? { ...f, [field]: value } : f));
    setMessage(null);
  };

  async function save() {
    if (!form) return;
    const parsed = profileInputSchema.safeParse({
      fullName: form.full_name,
      phone: form.phone.trim() || undefined,
      emergencyContactName: form.emergency_contact_name.trim() || undefined,
      emergencyContactPhone: form.emergency_contact_phone.trim() || undefined,
    });
    if (!parsed.success) {
      setMessage({ text: parsed.error.issues[0]?.message ?? 'Check your details.', error: true });
      return;
    }
    setSaving(true);
    const { error } = await supabase
      .from('profiles')
      .update({
        full_name: parsed.data.fullName,
        phone: parsed.data.phone ?? null,
        emergency_contact_name: parsed.data.emergencyContactName ?? null,
        emergency_contact_phone: parsed.data.emergencyContactPhone ?? null,
      })
      .eq('id', userId);
    setSaving(false);
    if (error) {
      setMessage({ text: "Your details didn't save. Try again.", error: true });
      return;
    }
    setForm(null);
    setMessage({ text: 'Saved. New bookings start with these details.', error: false });
    reload();
  }

  const stats: { icon: IconName; value: string; label: string }[] = [
    {
      icon: 'image-filter-hdr',
      value: String(summits),
      label: summits === 1 ? 'Summit' : 'Summits',
    },
    { icon: 'calendar-clock', value: String(upcoming.length), label: 'Upcoming' },
    {
      icon: 'triangle',
      value: highest ? highest.toLocaleString('en-PH') : '—',
      label: 'Highest (MASL)',
    },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={loader.refreshing} onRefresh={loader.refresh} />}>
      <AppHeader screen="Profile" right={<NotificationBell />} />

      <Card style={styles.identity}>
        <View style={styles.identityTop}>
          <View>
            <View style={[styles.avatarRing, { borderColor: theme.primarySoft }]}>
              <Avatar name={name} size={80} />
            </View>
            {ready ? (
              <View
                style={[
                  styles.avatarCheck,
                  { backgroundColor: theme.success, borderColor: theme.card },
                ]}>
                <Icon name="check" size={14} color="onPrimary" />
              </View>
            ) : null}
          </View>
          <View style={styles.flex}>
            <ThemedText type="title" themeColor="textHeading" numberOfLines={2}>
              {name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {email}
            </ThemedText>
            <View style={styles.badgeRow}>
              <Badge
                label={ready ? 'Ready to book' : 'Add emergency contact'}
                tone={ready ? 'success' : 'warning'}
                icon={ready ? 'check-circle-outline' : 'alert-outline'}
              />
            </View>
          </View>
        </View>
        {profile?.created_at ? (
          <ThemedText type="small" themeColor="textSecondary">
            Hiking with AkyatPH since {monthYear(profile.created_at)}. Your details fill in every
            booking, so the permit has what it needs.
          </ThemedText>
        ) : null}
        <Button
          label={form ? 'Close editor' : 'Edit profile'}
          icon={form ? 'close' : 'pencil-outline'}
          onPress={edit}
        />
        {message ? (
          <ThemedText type="smallStrong" themeColor={message.error ? 'danger' : 'success'}>
            {message.text}
          </ThemedText>
        ) : null}
      </Card>

      {form ? (
        <Card style={styles.form}>
          <View style={styles.row}>
            <Icon name="card-account-details-outline" size={22} color="textHeading" />
            <ThemedText type="headline" themeColor="textHeading">
              Your details
            </ThemedText>
          </View>
          <Field
            label="Full name (as on ID)"
            value={form.full_name}
            onChangeText={set('full_name')}
            autoComplete="name"
          />
          <Field
            label="Mobile number"
            placeholder="09171234567"
            value={form.phone}
            onChangeText={set('phone')}
            keyboardType="phone-pad"
            autoComplete="tel"
          />
          <Field
            label="Emergency contact"
            value={form.emergency_contact_name}
            onChangeText={set('emergency_contact_name')}
          />
          <Field
            label="Emergency contact number"
            placeholder="09171234567"
            value={form.emergency_contact_phone}
            onChangeText={set('emergency_contact_phone')}
            keyboardType="phone-pad"
          />
          <Button label="Save details" icon="content-save-outline" onPress={save} busy={saving} />
        </Card>
      ) : null}

      <Card tone="primary" style={styles.stats}>
        {stats.map((s, i) => (
          <View
            key={s.label}
            style={[
              styles.stat,
              i > 0 && { borderLeftColor: 'rgba(255, 255, 255, 0.15)', borderLeftWidth: 1 },
            ]}>
            <View style={styles.statIcon}>
              <Icon name={s.icon} size={18} color="primarySoft" />
            </View>
            <ThemedText type="metric" style={styles.statValue}>
              {s.value}
            </ThemedText>
            <ThemedText type="label" themeColor="primarySoft" style={styles.centerText}>
              {s.label.toUpperCase()}
            </ThemedText>
          </View>
        ))}
      </Card>

      <View
        style={[styles.segments, { backgroundColor: theme.surface }]}
        accessibilityRole="tablist">
        {(['upcoming', 'completed'] as const).map((key) => {
          const selected = list === key;
          const count = key === 'upcoming' ? upcoming.length : completed.length;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setList(key)}
              style={[styles.segment, selected && { backgroundColor: theme.primary }]}>
              <ThemedText type="smallStrong" themeColor={selected ? 'onPrimary' : 'textSecondary'}>
                {key === 'upcoming' ? 'Upcoming' : 'Completed'} ({count})
              </ThemedText>
            </Pressable>
          );
        })}
      </View>

      {shown.length ? (
        shown.map((trip) => <TripLog key={trip.id} trip={trip} />)
      ) : (
        <Card style={styles.empty}>
          <IconTile
            name={list === 'upcoming' ? 'calendar-blank-outline' : 'flag-checkered'}
            size={56}
            background="primarySoft"
            color="primary"
          />
          <ThemedText type="headlineSm" themeColor="textHeading">
            {list === 'upcoming' ? 'No upcoming climbs' : 'No summits yet'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            {list === 'upcoming'
              ? 'Book a departure and it shows up here with its permit status.'
              : 'Trips you finish show up here.'}
          </ThemedText>
          {list === 'upcoming' ? (
            <Button label="Find a climb" onPress={() => router.navigate('/')} />
          ) : null}
        </Card>
      )}

      <NotificationSettings
        userId={userId}
        email={email}
        on={profile?.email_notifications ?? true}
        onChanged={reload}
      />

      <GuideLink userId={userId} />

      <Button
        label="Sign out"
        variant="outline"
        icon="logout"
        onPress={() => supabase.auth.signOut()}
      />
      <Button
        label="Delete account"
        variant="link"
        onPress={() => router.push('/delete-account')}
      />
    </ScrollView>
  );
}

/** Guides open their trips here; anyone else can link their account with an operator's code. */
function GuideLink({ userId }: { userId: string }) {
  const loader = useLoader(userId, () => fetchGuideRecords(userId));
  const { reload } = loader;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );
  const operators = (loader.data ?? []).map((r) => r.operator?.name).filter(Boolean);
  return (
    <PressableScale accessibilityRole="link" onPress={() => router.push('/guide-trips')}>
      <Card style={styles.guideRow}>
        <IconTile name="hiking" size={40} background="primarySoft" color="primary" />
        <View style={styles.flex}>
          <ThemedText type="bodyStrong" themeColor="textHeading">
            Guide trips
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {operators.length
              ? `Hiker lists and check-in for ${operators.join(', ')}`
              : "Are you a mountain guide? Link your account with your operator's code."}
          </ThemedText>
        </View>
        <Icon name="chevron-right" size={22} color="textMuted" />
      </Card>
    </PressableScale>
  );
}

/** In-app notifications always show; email copies can be switched off, as on the website. */
function NotificationSettings({
  userId,
  email,
  on,
  onChanged,
}: {
  userId: string;
  email: string;
  on: boolean;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const { unread } = useUnreadNotifications();
  // The position the hiker picked; it stays once saved, and goes back if the save fails.
  const [picked, setPicked] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function toggle(next: boolean) {
    setPicked(next);
    setSaving(true);
    setProblem(null);
    const { error } = await supabase
      .from('profiles')
      .update({ email_notifications: next })
      .eq('id', userId);
    setSaving(false);
    if (error) {
      setPicked(null);
      setProblem("That didn't save. Try again.");
    } else onChanged();
  }

  return (
    <Card style={styles.form}>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/notifications')}
        style={({ pressed }) => [styles.spread, pressed && styles.pressed]}>
        <View style={styles.row}>
          <Icon name="bell-outline" size={22} color="textHeading" />
          <ThemedText type="headline" themeColor="textHeading">
            Notifications
          </ThemedText>
        </View>
        <View style={styles.row}>
          {unread > 0 ? <Badge label={`${unread} new`} tone="accent" /> : null}
          <Icon name="chevron-right" size={22} color="textMuted" />
        </View>
      </Pressable>
      <View style={[styles.switchRow, { borderTopColor: theme.border }]}>
        <View style={styles.flex}>
          <ThemedText type="bodyStrong" themeColor="textHeading">
            Email me a copy
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {email ? `Sent to ${email}. ` : ''}Updates always show here in the app.
          </ThemedText>
        </View>
        <Switch
          accessibilityLabel="Email me a copy of notifications"
          value={picked ?? on}
          disabled={saving}
          onValueChange={toggle}
          trackColor={{ true: theme.primary, false: theme.borderStrong }}
          thumbColor={Platform.OS === 'android' ? theme.card : undefined}
        />
      </View>
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
    </Card>
  );
}

/** A booked or finished climb, as a photo card like Stitch's trip log. */
function TripLog({ trip }: { trip: Trip }) {
  const theme = useTheme();
  const status = BOOKING_STATUS[trip.status];
  const { expedition } = trip;
  const done = trip.status === 'completed';
  const facts = [
    { label: 'Length', value: tripLength(expedition.start_date, expedition.end_date) },
    { label: 'Elevation', value: masl(expedition.trail.masl) },
    { label: 'Hikers', value: String(trip.seats) },
  ];
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={`${expedition.trail.name}, ${status.label}`}
      onPress={() => router.push({ pathname: '/booking/[id]', params: { id: trip.id } })}>
      <Card style={styles.log}>
        <TrailImage slug={expedition.trail.slug} style={styles.logPhoto}>
          <View style={styles.logTop}>
            <View style={styles.darkChip}>
              <Icon name="triangle" size={10} color="onPrimary" />
              <ThemedText type="label" style={styles.white}>
                {masl(expedition.trail.masl)}
              </ThemedText>
            </View>
            <DifficultyBadge difficulty={expedition.trail.difficulty} onPhoto />
          </View>
          <View style={styles.logBottom}>
            <View style={styles.darkChip}>
              <Icon name="calendar-blank-outline" size={13} color="onPrimary" />
              <ThemedText type="label" style={styles.white}>
                {formatDate(expedition.start_date)}
              </ThemedText>
            </View>
            <Badge
              label={status.label}
              tone={done ? 'success' : status.tone}
              icon={done ? 'check-decagram' : undefined}
            />
          </View>
        </TrailImage>
        <View style={styles.logBody}>
          <ThemedText type="headline" themeColor="textHeading">
            {expedition.trail.name}
          </ThemedText>
          <View style={styles.row}>
            <Icon name="map-marker-outline" size={16} color="accent" />
            <ThemedText
              type="small"
              themeColor="textSecondary"
              style={styles.flex}
              numberOfLines={1}>
              {expedition.title} · {place(expedition.trail)}
            </ThemedText>
          </View>
          <View style={[styles.facts, { backgroundColor: theme.surfaceLow }]}>
            {facts.map((f) => (
              <View key={f.label} style={styles.fact}>
                <ThemedText type="small" themeColor="textMuted">
                  {f.label}
                </ThemedText>
                <ThemedText
                  type="bodyStrong"
                  themeColor={f.label === 'Elevation' ? 'accent' : 'textHeading'}>
                  {f.value}
                </ThemedText>
              </View>
            ))}
          </View>
          <View style={styles.spread}>
            <ThemedText type="small" themeColor="textMuted">
              {plural(trip.seats, 'hiker')}
            </ThemedText>
            <View style={styles.row}>
              <ThemedText type="smallStrong" themeColor="accent">
                View booking
              </ThemedText>
              <Icon name="chevron-right" size={18} color="accent" />
            </View>
          </View>
        </View>
      </Card>
    </PressableScale>
  );
}

function AuthForm() {
  const theme = useTheme();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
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
    setNotice(null);
    const parsed =
      mode === 'sign-in'
        ? signInSchema.safeParse({ email, password })
        : signUpSchema.safeParse({ email, password, fullName });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your details.');
      return;
    }

    setBusy(true);
    if (mode === 'sign-in') {
      const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
      if (authError) setError("That email and password don't match an account.");
    } else {
      const { data, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (authError) setError(authError.message);
      else if (!data.session) setNotice('Check your email for a link to finish signing up.');
    }
    setBusy(false);
  }

  return (
    <View style={styles.section}>
      <View style={styles.welcome}>
        <IconTile name="image-filter-hdr" size={64} />
        <ThemedText type="display" themeColor="textHeading" style={styles.centerText}>
          {mode === 'sign-in' ? 'Welcome back' : 'Join AkyatPH'}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {mode === 'sign-in'
            ? 'Sign in to book climbs and track your permits.'
            : 'Book guided climbs with verified operators. We handle the permits.'}
        </ThemedText>
      </View>

      <Card style={styles.form}>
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
        />
        <Field
          label="Password"
          placeholder="8+ characters"
          autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />
        {mode === 'sign-in' ? (
          <ThemedText
            type="smallStrong"
            themeColor="success"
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
          <ThemedText type="smallStrong" themeColor="success">
            {notice}
          </ThemedText>
        )}

        <Button
          label={mode === 'sign-in' ? 'Sign in' : 'Create account'}
          onPress={submit}
          busy={busy}
        />
      </Card>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
          setError(null);
          setNotice(null);
        }}>
        <ThemedText type="smallStrong" themeColor="success" style={styles.centerText}>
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
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  pressed: { opacity: 0.85 },
  centerText: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { gap: Spacing.three },
  identity: { gap: Spacing.three, padding: Spacing.three + 4 },
  identityTop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatarRing: { borderWidth: 3, borderRadius: 46, padding: 3 },
  avatarCheck: {
    position: 'absolute',
    right: 0,
    bottom: 2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', marginTop: Spacing.two },
  form: { gap: Spacing.three },
  guideRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three,
  },
  stats: { flexDirection: 'row', paddingVertical: Spacing.three + 4, paddingHorizontal: 0 },
  stat: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: Spacing.two },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  statValue: { color: '#FFFFFF', fontSize: 26, lineHeight: 30 },
  segments: { flexDirection: 'row', borderRadius: Radius.full, padding: 4 },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  empty: { alignItems: 'center', gap: Spacing.three - 4, paddingVertical: Spacing.four },
  log: { padding: 0, gap: 0, overflow: 'hidden' },
  logPhoto: { height: 180, width: '100%' },
  logTop: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.two,
    padding: Spacing.three - 4,
  },
  logBottom: {
    position: 'absolute',
    left: Spacing.three - 4,
    right: Spacing.three - 4,
    bottom: Spacing.three - 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  darkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(1, 45, 29, 0.8)',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  white: { color: '#FFFFFF' },
  logBody: { padding: Spacing.three, gap: Spacing.two + 2 },
  facts: {
    flexDirection: 'row',
    borderRadius: Radius.md,
    paddingVertical: Spacing.three - 4,
    paddingHorizontal: Spacing.two,
  },
  fact: { flex: 1, alignItems: 'center', gap: 2 },
  welcome: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  divider: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  forgot: { alignSelf: 'flex-end', marginTop: -Spacing.one },
});
