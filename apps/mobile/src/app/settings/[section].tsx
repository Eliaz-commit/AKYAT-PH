import { profileInputSchema } from '@akyatph/schemas';
import { Redirect, Stack, router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommunitySettings } from '@/components/community-settings';
import { haptic } from '@/components/motion';
import { OfflinePacks } from '@/components/offline-packs';
import { PushSetting } from '@/components/push-setting';
import { SecuritySettings } from '@/components/security-settings';
import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Field, Icon } from '@/components/ui';
import { MaxContentWidth, PageGutter, Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { useUnreadNotifications } from '@/lib/notifications';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

const titles = {
  personal: 'Edit profile',
  community: 'Public profile',
  alerts: 'Notifications',
  offline: 'Offline trails',
  security: 'Sign-in and security',
};

async function fetchDetails(userId: string) {
  return must(
    await supabase
      .from('profiles')
      .select(
        'full_name, phone, emergency_contact_name, emergency_contact_phone, email_notifications, bio, show_climbs',
      )
      .eq('id', userId)
      .maybeSingle(),
  );
}
type Details = Awaited<ReturnType<typeof fetchDetails>>;

export default function SettingsDetail() {
  const { section } = useLocalSearchParams<{ section: keyof typeof titles }>();
  const { session, loading } = useSession();
  const userId = session?.user.id;
  const needsDetails = section === 'personal' || section === 'community' || section === 'alerts';
  const details = useLoader(userId && needsDetails ? userId : null, () => fetchDetails(userId!));
  if (loading) return <ActivityIndicator />;
  if (!userId) return <Redirect href="/account" />;
  if (!Object.hasOwn(titles, section)) return <Redirect href="/settings" />;
  const profile = details.data;
  const email = session.user.email ?? '';
  return (
    <SafeAreaView edges={['bottom']} style={styles.page}>
      <Stack.Screen options={{ title: titles[section] }} />
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {section === 'offline' ? (
            <OfflinePacks />
          ) : section === 'security' ? (
            <>
              <SecuritySettings userId={userId} />
              <Pressable
                accessibilityRole="link"
                style={styles.deleteButton}
                onPress={() => router.push('/delete-account')}>
                <ThemedText themeColor="danger" type="bodyStrong">
                  Delete account
                </ThemedText>
              </Pressable>
            </>
          ) : details.loading ? (
            <ActivityIndicator />
          ) : profile === undefined ? (
            <View style={styles.form}>
              <ThemedText>Couldn’t load your details.</ThemedText>
              <Button label="Try again" onPress={details.reload} />
            </View>
          ) : section === 'personal' ? (
            <PersonalDetails key={userId} profile={profile} userId={userId} email={email} />
          ) : section === 'community' ? (
            <CommunitySettings
              userId={userId}
              bio={profile?.bio ?? null}
              showClimbs={profile?.show_climbs ?? false}
              onChanged={details.reload}
            />
          ) : (
            <NotificationSettings
              userId={userId}
              email={email}
              on={profile?.email_notifications ?? true}
              onChanged={details.reload}
            />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type ProfileFields = {
  full_name: string;
  phone: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

function PersonalDetails({
  userId,
  profile,
  email,
}: {
  userId: string;
  profile: Details;
  email: string;
}) {
  const navigation = useNavigation();
  const [form, setForm] = useState<ProfileFields>(() => ({
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ?? '',
    emergency_contact_name: profile?.emergency_contact_name ?? '',
    emergency_contact_phone: profile?.emergency_contact_phone ?? '',
  }));
  const [message, setMessage] = useState<string | null>(null);
  // Keyed by the schema's field names (fullName, phone, ...), shown under each field.
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = (field: keyof ProfileFields) => (value: string) => {
    setForm((f) => ({ ...f, [field]: value }));
    setMessage(null);
  };

  async function save() {
    if (saving) return;
    const parsed = profileInputSchema.safeParse({
      fullName: form.full_name,
      phone: form.phone.trim() || undefined,
      emergencyContactName: form.emergency_contact_name.trim() || undefined,
      emergencyContactPhone: form.emergency_contact_phone.trim() || undefined,
    });
    setErrors({});
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) next[String(issue.path[0])] ??= issue.message;
      setErrors(next);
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
      .eq('id', userId)
      .select('id')
      .single();
    setSaving(false);
    if (error) {
      setMessage("Your details didn't save. Try again.");
      return;
    }
    // A slow save must not close a screen the hiker opened while waiting.
    if (!navigation.isFocused()) return;
    haptic.success();

    if (router.canGoBack()) router.back();
    else router.replace('/account');
  }
  return (
    <View style={styles.form}>
      {email ? (
        <ThemedText type="small" themeColor="textSecondary">
          {email}
        </ThemedText>
      ) : null}
      <Field
        label="Full name (as on ID)"
        editable={!saving}
        value={form.full_name}
        onChangeText={set('full_name')}
        autoComplete="name"
        error={errors.fullName}
      />
      <Field
        label="Mobile number"
        editable={!saving}
        placeholder="09171234567"
        value={form.phone}
        onChangeText={set('phone')}
        keyboardType="phone-pad"
        autoComplete="tel"
        error={errors.phone}
      />
      <ThemedText type="headlineSm" style={styles.emergency}>
        Emergency contact
      </ThemedText>
      <ThemedText themeColor="textSecondary" type="small">
        Add someone your guide can reach during a hike.
      </ThemedText>
      <Field
        label="Contact name"
        editable={!saving}
        value={form.emergency_contact_name}
        onChangeText={set('emergency_contact_name')}
        error={errors.emergencyContactName}
      />
      <Field
        label="Contact number"
        editable={!saving}
        placeholder="09171234567"
        value={form.emergency_contact_phone}
        onChangeText={set('emergency_contact_phone')}
        keyboardType="phone-pad"
        error={errors.emergencyContactPhone}
      />

      {message ? (
        <ThemedText accessibilityLiveRegion="polite" type="smallStrong" themeColor="danger">
          {message}
        </ThemedText>
      ) : null}
      <Button label="Save details" busy={saving} onPress={save} />
    </View>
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
    <View style={styles.form}>
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push('/notifications')}
        style={({ pressed }) => [styles.spread, pressed && styles.pressed]}>
        <View style={styles.row}>
          <Icon name="bell-outline" size={22} color="textHeading" />
          <ThemedText type="headline" themeColor="textHeading">
            Inbox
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
            Email updates
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {email ? `Sent to ${email}. ` : ''}You can always check your inbox.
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
      <PushSetting />
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth },
  content: { paddingHorizontal: PageGutter, paddingVertical: Spacing.four, gap: Spacing.four },
  flex: { flex: 1 },
  form: { gap: Spacing.three },
  emergency: { marginTop: Spacing.three, marginBottom: -6 },
  deleteButton: { alignSelf: 'flex-start', paddingVertical: 14 },
  pressed: { opacity: 0.7 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
  },
});
