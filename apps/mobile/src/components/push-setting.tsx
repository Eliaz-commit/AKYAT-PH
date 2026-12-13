import { useEffect, useState } from 'react';
import { Linking, Platform, StyleSheet, Switch, View } from 'react-native';

import { haptic } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import { PUSH_SUPPORTED, disablePush, enablePush, pushEnabled } from '@/lib/push';

/** The "Notifications on this phone" switch, under the email one in notification settings. */
export function PushSetting() {
  const theme = useTheme();
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    let active = true;
    void pushEnabled().then((enabled) => {
      if (active) setOn(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!PUSH_SUPPORTED) return null;

  async function toggle(next: boolean) {
    setBusy(true);
    setProblem(null);
    setDeclined(false);
    try {
      if (next) {
        const allowed = await enablePush();
        setOn(allowed);
        if (allowed) haptic.success();
        else setDeclined(true);
      } else {
        await disablePush();
        setOn(false);
      }
    } catch (e) {
      setProblem(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.row, { borderTopColor: theme.border }]}>
      <View style={styles.body}>
        <View style={styles.text}>
          <ThemedText type="bodyStrong" themeColor="textHeading">
            Notifications on this phone
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Payments, permits, and replies, even when the app is closed.
          </ThemedText>
        </View>
        <Switch
          accessibilityLabel="Notifications on this phone"
          value={on ?? false}
          disabled={busy || on === null}
          onValueChange={toggle}
          trackColor={{ true: theme.primary, false: theme.borderStrong }}
          thumbColor={Platform.OS === 'android' ? theme.card : undefined}
        />
      </View>
      {declined ? (
        <ThemedText
          type="smallStrong"
          themeColor="warmText"
          accessibilityRole="link"
          onPress={() => Linking.openSettings()}>
          Notifications are off for AkyatPH. Turn them on in Settings ↗
        </ThemedText>
      ) : null}
      {problem ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {problem}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.three, gap: Spacing.two },
  body: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  text: { flex: 1 },
});
