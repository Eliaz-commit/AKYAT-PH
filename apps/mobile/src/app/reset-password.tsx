import { signInSchema } from '@akyatph/schemas';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, IconTile } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

// Password reset by emailed code, so it works wherever the hiker reads their email.
// The Reset Password email template has to show {{ .Token }} (README, Password reset).

type Step = 'email' | 'code' | 'done';

const emailSchema = signInSchema.shape.email;
const passwordSchema = signInSchema.shape.password;

/** Supabase auth errors carry an HTTP status; 429 means too many emails or tries. */
function tooMany(error: unknown) {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 429;
}

export default function ResetPasswordScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  // The code signs the hiker in; if saving the password then fails, retry without it.
  const [verified, setVerified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function sendCode() {
    setError(null);
    setNotice(null);
    const parsed = emailSchema.safeParse(email.trim());
    if (!parsed.success) {
      setError('Enter the email you signed up with.');
      return;
    }
    setBusy(true);
    const { error: sendError } = await supabase.auth.resetPasswordForEmail(parsed.data);
    setBusy(false);
    if (sendError) {
      setError(
        tooMany(sendError)
          ? 'Too many emails just now. Wait a few minutes, then try again.'
          : "The email didn't send. Try again.",
      );
      return;
    }
    setEmail(parsed.data);
    setCode('');
    setStep('code');
    setNotice(step === 'code' ? 'We sent a new code.' : null);
  }

  async function savePassword() {
    setError(null);
    setNotice(null);
    const token = code.replace(/\s/g, '');
    if (!verified && !/^\d{6,10}$/.test(token)) {
      setError('Enter the code from the email.');
      return;
    }
    const parsed = passwordSchema.safeParse(password);
    if (!parsed.success) {
      setError(`New password: ${parsed.error.issues[0]?.message ?? 'too short'}.`);
      return;
    }

    setBusy(true);
    try {
      if (!verified) {
        const { error: codeError } = await supabase.auth.verifyOtp({
          email,
          token,
          type: 'recovery',
        });
        if (codeError) {
          setError(
            tooMany(codeError)
              ? 'Too many tries. Wait a few minutes, then send a new code.'
              : 'That code is wrong or has expired. Check the email, or send a new code.',
          );
          return;
        }
        setVerified(true);
      }
      const { error: saveError } = await supabase.auth.updateUser({ password: parsed.data });
      if (saveError) {
        setError(
          saveError.code === 'same_password'
            ? 'Pick a password different from your old one.'
            : saveError.code === 'weak_password'
              ? 'That password is too easy to guess. Try a longer one.'
              : "Your new password didn't save. Try again.",
        );
        return;
      }
      setStep('done');
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled">
        <View style={styles.intro}>
          <IconTile
            name={step === 'done' ? 'lock-check-outline' : 'lock-reset'}
            size={64}
            background="primarySoft"
            color="primary"
          />
          <ThemedText type="title" themeColor="textHeading" style={styles.centerText}>
            {step === 'done' ? 'Password changed' : 'Reset your password'}
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centerText}>
            {step === 'email'
              ? "We'll email you a code to set a new password."
              : step === 'code'
                ? `If ${email} has an account, a code is on its way. It can take a minute; check spam too.`
                : "You're signed in with your new password."}
          </ThemedText>
        </View>

        {step === 'done' ? (
          <Button label="Go to your profile" onPress={() => router.navigate('/account')} />
        ) : (
          <Card style={styles.form}>
            {step === 'email' ? (
              <Field
                label="Email"
                placeholder="you@example.com"
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                onSubmitEditing={sendCode}
                returnKeyType="send"
              />
            ) : (
              <>
                {!verified ? (
                  <Field
                    label="Code from the email"
                    placeholder="123456"
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    maxLength={10}
                    value={code}
                    onChangeText={setCode}
                  />
                ) : null}
                <Field
                  label="New password"
                  placeholder="8+ characters"
                  autoComplete="new-password"
                  textContentType="newPassword"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                  onSubmitEditing={savePassword}
                />
              </>
            )}

            {error ? (
              <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
                {error}
              </ThemedText>
            ) : null}
            {notice ? (
              <ThemedText type="smallStrong" themeColor="success" accessibilityLiveRegion="polite">
                {notice}
              </ThemedText>
            ) : null}

            <Button
              label={step === 'email' ? 'Send code' : 'Set new password'}
              onPress={step === 'email' ? sendCode : savePassword}
              busy={busy}
            />
          </Card>
        )}

        {step === 'code' && !verified ? (
          <View style={styles.links}>
            <Button label="Send a new code" variant="link" size="sm" onPress={sendCode} />
            <Button
              label="Use a different email"
              variant="link"
              size="sm"
              onPress={() => {
                setStep('email');
                setError(null);
                setNotice(null);
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  scroll: { width: '100%', maxWidth: MaxContentWidth },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  intro: { alignItems: 'center', gap: Spacing.two, marginTop: Spacing.two },
  centerText: { textAlign: 'center' },
  form: { gap: Spacing.three },
  links: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: Spacing.two },
});
