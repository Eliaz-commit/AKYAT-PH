import { profileInputSchema, signInSchema, signUpSchema } from '@akyatph/schemas';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { AppHeader, Avatar, Badge, Button, Card, Field, Icon, IconTile } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function AccountScreen() {
  const theme = useTheme();
  const { session, loading } = useSession();

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <AppHeader screen="Profile" />
            {loading ? (
              <ActivityIndicator />
            ) : session ? (
              <Profile userId={session.user.id} email={session.user.email ?? ''} />
            ) : (
              <AuthForm />
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

type ProfileFields = {
  full_name: string;
  phone: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
};

function Profile({ userId, email }: { userId: string; email: string }) {
  const [form, setForm] = useState<ProfileFields | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('full_name, phone, emergency_contact_name, emergency_contact_phone')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) =>
        setForm({
          full_name: data?.full_name ?? '',
          phone: data?.phone ?? '',
          emergency_contact_name: data?.emergency_contact_name ?? '',
          emergency_contact_phone: data?.emergency_contact_phone ?? '',
        }),
      );
  }, [userId]);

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
    setMessage(
      error
        ? { text: "Your details didn't save. Try again.", error: true }
        : { text: 'Saved. New bookings start with these details.', error: false },
    );
  }

  const ready = form !== null;
  const complete =
    ready && !!form.phone && !!form.emergency_contact_name && !!form.emergency_contact_phone;

  return (
    <View style={styles.section}>
      <Card style={styles.identity}>
        <Avatar name={form?.full_name || email} size={72} />
        <View style={styles.flex}>
          <ThemedText type="title" themeColor="textHeading" numberOfLines={2}>
            {form?.full_name || 'My profile'}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {email}
          </ThemedText>
          {ready ? (
            <View style={styles.badgeRow}>
              <Badge
                label={complete ? 'Ready to book' : 'Add emergency contact'}
                tone={complete ? 'success' : 'warning'}
                icon={complete ? 'check-circle-outline' : 'alert-outline'}
              />
            </View>
          ) : null}
        </View>
      </Card>

      <Card style={styles.form}>
        <View style={styles.row}>
          <Icon name="card-account-details-outline" size={22} color="textHeading" />
          <ThemedText type="headline" themeColor="textHeading">
            Your details
          </ThemedText>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          We fill these in when you book, so the permit has what it needs.
        </ThemedText>
        {form ? (
          <>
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
            {message ? (
              <ThemedText type="smallStrong" themeColor={message.error ? 'danger' : 'success'}>
                {message.text}
              </ThemedText>
            ) : null}
            <Button label="Save details" icon="content-save-outline" onPress={save} busy={saving} />
          </>
        ) : (
          <ActivityIndicator />
        )}
      </Card>

      <Button
        label="Sign out"
        variant="outline"
        icon="logout"
        onPress={() => supabase.auth.signOut()}
      />
    </View>
  );
}

function AuthForm() {
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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
  content: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.four,
    paddingBottom: BottomTabInset + Spacing.five,
  },
  section: { gap: Spacing.three },
  identity: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  badgeRow: { flexDirection: 'row', marginTop: Spacing.two },
  form: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  welcome: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.three },
  centerText: { textAlign: 'center' },
});
