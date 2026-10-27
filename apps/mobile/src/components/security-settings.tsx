import { signInSchema } from '@akyatph/schemas';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FadeInView, haptic } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useLoader } from '@/hooks/use-loader';
import { supabase } from '@/lib/supabase';

// Changing the sign-in email and password, with the same rules as the website's account
// page. Forgotten passwords go through the reset-password screen instead.

const emailSchema = signInSchema.shape.email;
const passwordSchema = signInSchema.shape.password;

/** Where email-change links land: the website's confirm page, when the app knows it. */
const SITE_URL = process.env.EXPO_PUBLIC_SITE_URL;

type Note = { text: string; error: boolean } | null;

/** Supabase auth errors carry an HTTP status; 429 means too many emails or tries. */
const tooMany = (error: { status?: number }) => error.status === 429;

export function SecuritySettings({ userId }: { userId: string }) {
  const theme = useTheme();
  // Fresh from the server, so a pending email change and new sign-in methods show.
  const auth = useLoader(userId, async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error) throw error;
    return data.user;
  });
  const [open, setOpen] = useState<'email' | 'password' | null>(null);
  const user = auth.data;
  const providers = new Set(user?.identities?.map((i) => i.provider));
  const hasPassword = providers.has('email');
  const hasGoogle = providers.has('google');

  const toggle = (which: 'email' | 'password') => {
    haptic.select();
    setOpen(open === which ? null : which);
  };

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Icon name="shield-lock-outline" size={22} color="textHeading" />
        <ThemedText type="headline" themeColor="textHeading">
          Sign-in and security
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {hasGoogle && hasPassword
          ? 'You sign in with Google or with your email and password.'
          : hasGoogle
            ? 'You sign in with Google. Add a password to also sign in with your email.'
            : 'You sign in with your email and password.'}
      </ThemedText>

      <Row
        icon="email-outline"
        title="Email"
        value={user?.email ?? ''}
        note={user?.new_email ? `Waiting for you to confirm ${user.new_email}` : undefined}
        action={open === 'email' ? 'Close' : 'Change'}
        onPress={() => toggle('email')}
      />
      {open === 'email' && user ? (
        <FadeInView>
          <EmailForm
            current={user.email ?? ''}
            onSent={() => {
              auth.reload();
            }}
          />
        </FadeInView>
      ) : null}

      <View style={[styles.rule, { backgroundColor: theme.border }]} />

      <Row
        icon="lock-outline"
        title="Password"
        value={hasPassword ? '••••••••' : 'None yet'}
        action={open === 'password' ? 'Close' : hasPassword ? 'Change' : 'Add'}
        onPress={() => toggle('password')}
      />
      {open === 'password' && user ? (
        <FadeInView>
          <PasswordForm
            email={user.email ?? ''}
            hasPassword={hasPassword}
            onSaved={() => auth.reload()}
          />
        </FadeInView>
      ) : null}
    </Card>
  );
}

function Row({
  icon,
  title,
  value,
  note,
  action,
  onPress,
}: {
  icon: 'email-outline' | 'lock-outline';
  title: string;
  value: string;
  note?: string;
  action: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.item}>
      <Icon name={icon} size={20} color="primary" />
      <View style={styles.flex}>
        <ThemedText type="bodyStrong" themeColor="textHeading">
          {title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {value}
        </ThemedText>
        {note ? (
          <ThemedText type="small" themeColor="warmText">
            {note}
          </ThemedText>
        ) : null}
      </View>
      <Pressable accessibilityRole="button" hitSlop={8} onPress={onPress}>
        <ThemedText type="smallStrong" themeColor="accent">
          {action}
        </ThemedText>
      </Pressable>
    </View>
  );
}

/**
 * Starts an email change. Supabase emails a confirmation link; with secure email change on
 * (its default), both the current and the new address get one and both must be opened.
 */
function EmailForm({ current, onSent }: { current: string; onSent: () => void }) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  async function send() {
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) return setNote({ text: 'Enter a valid email.', error: true });
    if (parsed.data.toLowerCase() === current.toLowerCase()) {
      return setNote({ text: "That's already your email.", error: true });
    }
    setBusy(true);
    setNote(null);
    const { error } = await supabase.auth.updateUser(
      { email: parsed.data },
      SITE_URL ? { emailRedirectTo: `${SITE_URL}/auth/confirm?next=%2Faccount` } : undefined,
    );
    setBusy(false);
    if (error) {
      setNote({
        error: true,
        text:
          error.code === 'email_exists'
            ? 'Another account already uses that email.'
            : tooMany(error)
              ? 'Too many emails just now. Wait a few minutes, then try again.'
              : "The confirmation email didn't send. Try again.",
      });
      return;
    }
    haptic.success();
    setNote({
      error: false,
      text: `Almost done. Open the link we sent to ${parsed.data}. If a link also arrives at ${current}, open that one too.`,
    });
    onSent();
  }

  return (
    <View style={styles.form}>
      <Field
        label="New email"
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setNote(null);
        }}
      />
      {note ? (
        <ThemedText
          type="smallStrong"
          themeColor={note.error ? 'danger' : 'success'}
          accessibilityLiveRegion="polite">
          {note.text}
        </ThemedText>
      ) : null}
      <Button label="Send confirmation link" icon="email-fast-outline" busy={busy} onPress={send} />
    </View>
  );
}

/**
 * Sets a new password. Accounts that already have one confirm it first, so someone holding
 * an unlocked phone can't lock the owner out. Google-only accounts can add one.
 */
function PasswordForm({
  email,
  hasPassword,
  onSaved,
}: {
  email: string;
  hasPassword: boolean;
  onSaved: () => void;
}) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  async function save() {
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      return setNote({ text: parsed.error.issues[0]?.message ?? 'Too short.', error: true });
    }
    if (hasPassword && !currentPassword) {
      return setNote({ text: 'Enter your current password.', error: true });
    }
    setBusy(true);
    setNote(null);
    if (hasPassword) {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
      });
      if (error) {
        setBusy(false);
        return setNote({
          error: true,
          text: tooMany(error)
            ? 'Too many tries. Wait a few minutes, then try again.'
            : "That isn't your current password.",
        });
      }
    }
    const { error } = await supabase.auth.updateUser({ password: parsed.data });
    setBusy(false);
    if (error) {
      setNote({
        error: true,
        text:
          error.code === 'same_password'
            ? 'Pick a password different from your current one.'
            : error.code === 'weak_password'
              ? 'That password is too easy to guess. Try a longer one.'
              : "Your new password didn't save. Try again.",
      });
      return;
    }
    haptic.success();
    setCurrentPassword('');
    setPassword('');
    setNote({
      error: false,
      text: hasPassword
        ? 'Password changed.'
        : 'Password added. You can now sign in with your email and this password too.',
    });
    onSaved();
  }

  return (
    <View style={styles.form}>
      {hasPassword ? (
        <Field
          label="Current password"
          secureTextEntry
          autoComplete="current-password"
          value={currentPassword}
          onChangeText={(v) => {
            setCurrentPassword(v);
            setNote(null);
          }}
        />
      ) : null}
      <Field
        label={hasPassword ? 'New password' : 'Password'}
        placeholder="8+ characters"
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setNote(null);
        }}
      />
      {note ? (
        <ThemedText
          type="smallStrong"
          themeColor={note.error ? 'danger' : 'success'}
          accessibilityLiveRegion="polite">
          {note.text}
        </ThemedText>
      ) : null}
      <Button
        label={hasPassword ? 'Change password' : 'Add password'}
        icon="lock-check-outline"
        busy={busy}
        onPress={save}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  item: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  flex: { flex: 1, gap: 1 },
  form: { gap: Spacing.three },
  rule: { height: StyleSheet.hairlineWidth },
});
