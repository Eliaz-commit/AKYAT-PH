import { signInSchema, signUpSchema } from '@akyatph/schemas';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

export default function AccountScreen() {
  const { session, loading } = useSession();

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
    </ThemedView>
  );
}

type Booking = { id: string; reference: string; status: string; seats: number };

function Profile({ userId, email }: { userId: string; email: string }) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);

  useEffect(() => {
    supabase
      .from('profiles')
      .select('full_name')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => setName(data?.full_name ?? ''));
    // RLS only returns this user's bookings.
    supabase
      .from('bookings')
      .select('id, reference, status, seats')
      .order('created_at', { ascending: false })
      .then(({ data }) => setBookings((data ?? []) as Booking[]));
  }, [userId]);

  return (
    <View style={styles.section}>
      <ThemedText type="subtitle">{name || 'My account'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {email}
      </ThemedText>

      <ThemedText type="smallBold" style={styles.heading}>
        My bookings
      </ThemedText>
      {bookings.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          No bookings yet.
        </ThemedText>
      ) : (
        bookings.map((b) => (
          <ThemedView
            key={b.id}
            type="backgroundElement"
            style={[styles.row, { borderColor: theme.border }]}>
            <ThemedText type="small">
              {b.reference} · {b.seats} {b.seats === 1 ? 'seat' : 'seats'}
            </ThemedText>
            <ThemedText type="smallBold" themeColor="textSecondary">
              {b.status.replace('_', ' ').toUpperCase()}
            </ThemedText>
          </ThemedView>
        ))
      )}

      <Pressable
        accessibilityRole="button"
        onPress={() => supabase.auth.signOut()}
        style={({ pressed }) => [
          styles.secondaryButton,
          { borderColor: theme.border },
          pressed && styles.pressed,
        ]}>
        <ThemedText type="smallBold">Sign out</ThemedText>
      </Pressable>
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

  const inputStyle = [
    styles.input,
    { borderColor: theme.border, color: theme.text, backgroundColor: theme.backgroundElement },
  ];

  return (
    <View style={styles.section}>
      <ThemedText type="subtitle">{mode === 'sign-in' ? 'Sign in' : 'Create account'}</ThemedText>

      {mode === 'sign-up' && (
        <TextInput
          placeholder="Full name"
          placeholderTextColor={theme.textSecondary}
          autoComplete="name"
          value={fullName}
          onChangeText={setFullName}
          style={inputStyle}
        />
      )}
      <TextInput
        placeholder="Email"
        placeholderTextColor={theme.textSecondary}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={inputStyle}
      />
      <TextInput
        placeholder="Password (8+ characters)"
        placeholderTextColor={theme.textSecondary}
        autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
        secureTextEntry
        value={password}
        onChangeText={setPassword}
        style={inputStyle}
      />

      {error && (
        <ThemedText type="small" themeColor="danger">
          {error}
        </ThemedText>
      )}
      {notice && (
        <ThemedText type="small" themeColor="primary">
          {notice}
        </ThemedText>
      )}

      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={submit}
        style={({ pressed }) => [
          styles.primaryButton,
          { backgroundColor: theme.primary },
          (pressed || busy) && styles.pressed,
        ]}>
        <ThemedText type="smallBold" themeColor="onPrimary">
          {busy ? 'One moment…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}
        </ThemedText>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in');
          setError(null);
          setNotice(null);
        }}>
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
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
  content: { padding: Spacing.three, paddingBottom: BottomTabInset + Spacing.three },
  section: { gap: Spacing.three },
  heading: { marginTop: Spacing.three },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: Spacing.three,
    fontSize: 16,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
  },
  primaryButton: { height: 48, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  secondaryButton: {
    height: 48,
    borderRadius: 999,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.three,
  },
  pressed: { opacity: 0.7 },
  center: { textAlign: 'center' },
});
