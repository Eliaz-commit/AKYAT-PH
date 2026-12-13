import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ThemedText } from '@/components/themed-text';
import { Icon, type IconName } from '@/components/ui';
import { Colors, MaxContentWidth, PageGutter, Spacing } from '@/constants/theme';
import { disablePush } from '@/lib/push';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

function Row({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <Icon name={icon} size={22} color="primary" />
      <ThemedText style={styles.flex} type="body">
        {label}
      </ThemedText>
      <Icon name="chevron-right" color="textMuted" size={20} />
    </Pressable>
  );
}

export default function Settings() {
  const { session, loading } = useSession();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    setBusy(true);
    setFailed(false);
    try {
      await disablePush().catch(() => {});
      const { error } = await supabase.auth.signOut();
      if (error) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <ActivityIndicator />;
  if (!session) return <Redirect href="/account" />;
  return (
    <SafeAreaView edges={['bottom']} style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <View>
          <ThemedText type="headlineSm" style={styles.heading}>
            Account
          </ThemedText>
          <Row
            label="Personal details"
            icon="account-outline"
            onPress={() => router.push('/settings/personal')}
          />
          <Row
            label="Public profile"
            icon="account-eye-outline"
            onPress={() => router.push('/settings/community')}
          />
          <Row
            label="Sign-in and security"
            icon="shield-lock-outline"
            onPress={() => router.push('/settings/security')}
          />
        </View>
        <View>
          <ThemedText type="headlineSm" style={styles.heading}>
            Preferences
          </ThemedText>
          <Row
            label="Notifications"
            icon="bell-outline"
            onPress={() => router.push('/settings/alerts')}
          />
          <Row
            label="Offline trails"
            icon="cloud-download-outline"
            onPress={() => router.push('/settings/offline')}
          />
        </View>
        <View>
          <ThemedText type="headlineSm" style={styles.heading}>
            For guides
          </ThemedText>
          <Row label="Guide trips" icon="hiking" onPress={() => router.push('/guide-trips')} />
        </View>
        <View>
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={signOut}
            style={({ pressed }) => [styles.signOut, pressed && styles.pressed]}>
            <Icon name="logout" size={22} color="primary" />
            <ThemedText type="bodyStrong" themeColor="primary">
              {busy ? 'Signing out…' : 'Sign out'}
            </ThemedText>
          </Pressable>
          {failed ? (
            <ThemedText themeColor="danger" type="small">
              Couldn’t sign out. Try again.
            </ThemedText>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, alignSelf: 'center', width: '100%', maxWidth: MaxContentWidth },
  content: { paddingHorizontal: PageGutter, paddingVertical: Spacing.four, gap: 30 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 56,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  signOut: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48 },
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  heading: { marginBottom: 4 },
});
