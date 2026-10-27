import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { DrawnCheck, FadeInView, haptic } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Icon, Notice } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { confirm } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { meetingTime } from '@/lib/format';
import { fetchReturnStatus, markGroupReturned } from '@/lib/guide';

/**
 * The group's check-out, on the guide's trip screen. Once someone has checked in, the
 * guide checks the group out when everyone is back. Two hours past the planned return
 * without it, the operator's team and AkyatPH admins are alerted.
 */
export function ReturnCard({
  expeditionId,
  checkedIn,
}: {
  expeditionId: string;
  checkedIn: number;
}) {
  const theme = useTheme();
  const status = useLoader(`return:${expeditionId}:${checkedIn}`, () =>
    fetchReturnStatus(expeditionId),
  );
  const [busy, setBusy] = useState(false);
  const s = status.data;
  if (!s || (s.checked_in === 0 && !s.returned_at)) return null;

  async function checkOut(returned: boolean) {
    const ok = returned
      ? await confirm(
          'Is everyone back?',
          'Check the group out only when every hiker is off the trail and accounted for.',
          "Everyone's back",
          { cancel: 'Not yet', destructive: false },
        )
      : await confirm('Undo the check-out?', 'The group shows as still on the trail.', 'Undo');
    if (!ok) return;
    setBusy(true);
    try {
      await markGroupReturned(expeditionId, returned);
      if (returned) haptic.success();
      status.reload();
    } catch (e) {
      Alert.alert("Couldn't save", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (s.returned_at) {
    return (
      <FadeInView key="back">
        <Card tone="primarySoft" style={styles.back}>
          <View style={[styles.mark, { backgroundColor: theme.primary }]}>
            <DrawnCheck size={26} strokeWidth={3} delay={120} />
          </View>
          <View style={styles.flex}>
            <ThemedText type="headlineSm" themeColor="onPrimarySoft">
              Group checked out
            </ThemedText>
            <ThemedText type="small" themeColor="onPrimarySoft">
              Back safe · {meetingTime(s.returned_at)}
            </ThemedText>
          </View>
          <Button
            label="Undo"
            variant="link"
            size="sm"
            disabled={busy}
            onPress={() => checkOut(false)}
          />
        </Card>
      </FadeInView>
    );
  }

  const overdue = !!s.overdue_alerted_at;
  return (
    <FadeInView key="out">
      <View style={styles.stack}>
        {overdue ? (
          <Notice icon="alert-octagon-outline" tone="danger" title="Overdue: alerts went out">
            {`The group was due back by ${meetingTime(s.return_deadline)}. The operator and AkyatPH were alerted. Check the group out as soon as everyone is back.`}
          </Notice>
        ) : null}
        <Card style={styles.out}>
          <View style={styles.row}>
            <Icon name="hiking" size={22} color="primary" />
            <View style={styles.flex}>
              <ThemedText type="headlineSm" themeColor="textHeading">
                On the trail
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Due back by {meetingTime(s.return_deadline)}
              </ThemedText>
            </View>
          </View>
          <Button
            label="Everyone's back · Check out"
            icon="flag-checkered"
            variant={overdue ? 'accent' : 'primary'}
            busy={busy}
            onPress={() => checkOut(true)}
          />
        </Card>
      </View>
    </FadeInView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
  out: { gap: Spacing.three },
  back: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  mark: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
