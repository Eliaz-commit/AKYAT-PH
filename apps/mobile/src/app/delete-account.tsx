import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Icon, Notice, type IconName } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { deleteAccount, deletionBlockers } from '@/lib/account';
import { errorMessage } from '@/lib/errors';
import { useSession } from '@/lib/session';

/** The word to type before the button works. */
const WORD = 'DELETE';

const GOES: { icon: IconName; text: string }[] = [
  { icon: 'account-outline', text: 'Your profile, phone, and emergency contact' },
  { icon: 'star-outline', text: 'Your reviews' },
  { icon: 'leaf', text: 'Your plant finds and their photos' },
  { icon: 'bell-outline', text: 'Your notifications' },
  { icon: 'account-group-outline', text: "Your group's details on your bookings" },
];

export default function DeleteAccountScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const blockers = useLoader(userId, deletionBlockers);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  async function remove() {
    if (!userId) return;
    setBusy(true);
    setProblem(null);
    try {
      await deleteAccount(userId);
      router.navigate({ pathname: '/account', params: { deleted: '1' } });
    } catch (e) {
      setProblem(errorMessage(e, "Your account wasn't deleted. Try again."));
      setBusy(false);
      blockers.reload();
    }
  }

  if (!userId) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary">Sign in to manage your account.</ThemedText>
      </View>
    );
  }

  const list = blockers.data;
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.container, { backgroundColor: theme.background }]}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={blockers.refreshing} onRefresh={blockers.refresh} />
        }>
        <Card style={styles.section}>
          <ThemedText type="headline" themeColor="textHeading">
            What gets deleted
          </ThemedText>
          {GOES.map((item) => (
            <View key={item.text} style={styles.row}>
              <Icon name={item.icon} size={18} color="textSecondary" />
              <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                {item.text}
              </ThemedText>
            </View>
          ))}
          <ThemedText type="small" themeColor="textMuted">
            Bookings you made stay on the operator&apos;s records for their accounts, without your
            name. Medical certificates still on file are deleted within a day. You can&apos;t undo
            this.
          </ThemedText>
        </Card>

        {!list ? (
          blockers.error ? (
            <ThemedText themeColor="textSecondary">
              We couldn&apos;t check your account. Pull down to try again.
            </ThemedText>
          ) : (
            <ActivityIndicator />
          )
        ) : list.length > 0 ? (
          <Notice icon="alert-outline" tone="warning" title="Before you can delete your account">
            <View style={styles.blockers}>
              {list.map((b) =>
                b.reason === 'paid_booking' ? (
                  <Pressable
                    key={b.ref}
                    accessibilityRole="link"
                    onPress={() =>
                      router.push({ pathname: '/booking/[id]', params: { id: b.ref } })
                    }
                    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                    <ThemedText type="small" themeColor="warmText" style={styles.flex}>
                      Cancel your booking for{' '}
                      <ThemedText type="smallStrong" themeColor="warmText">
                        {b.label}
                      </ThemedText>
                      , or wait until the trip is over.
                    </ThemedText>
                    <Icon name="chevron-right" size={18} color="warmText" />
                  </Pressable>
                ) : (
                  <ThemedText key={b.ref} type="small" themeColor="warmText">
                    Make a teammate an owner of{' '}
                    <ThemedText type="smallStrong" themeColor="warmText">
                      {b.label}
                    </ThemedText>{' '}
                    on the AkyatPH website (Operator, then Team).
                  </ThemedText>
                ),
              )}
            </View>
          </Notice>
        ) : (
          <Card style={styles.section}>
            <Field
              label={`Type ${WORD} to confirm`}
              value={typed}
              onChangeText={(text) => {
                setTyped(text);
                setProblem(null);
              }}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
            />
            {problem ? (
              <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
                {problem}
              </ThemedText>
            ) : null}
            <Button
              label="Delete my account"
              variant="danger"
              icon="delete-outline"
              onPress={remove}
              busy={busy}
              disabled={typed.trim().toUpperCase() !== WORD}
            />
            <Button label="Keep my account" variant="link" onPress={() => router.back()} />
          </Card>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  scroll: { width: '100%', maxWidth: MaxContentWidth },
  content: { padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  section: { gap: Spacing.three - 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  blockers: { gap: Spacing.two, marginTop: Spacing.one },
  pressed: { opacity: 0.75 },
});
