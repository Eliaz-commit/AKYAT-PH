import { manilaToday } from '@akyatph/schemas';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { DrawnCheck, PopIn, PressableScale, haptic } from '@/components/motion';
import { PlantResult } from '@/components/plant-result';
import { ThemedText } from '@/components/themed-text';
import { Button, Icon, IconTile } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { errorMessage } from '@/lib/errors';
import { currentIdentification, floraNotes, saveFind } from '@/lib/flora';
import { formatDate } from '@/lib/format';
import { useSession } from '@/lib/session';

export default function PlantResultScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const [identification] = useState(currentIdentification);
  const [chosen, setChosen] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const names = identification?.matches.map((m) => m.scientificName) ?? [];
  const notes = useLoader(names.length ? names.join('|') : null, () => floraNotes(names));

  if (!identification || identification.matches.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '' }} />
        <IconTile name="leaf-off" size={64} background="primarySoft" color="primary" />
        <ThemedText type="title" themeColor="textHeading" style={styles.centerText}>
          We couldn&apos;t name this plant
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          Get closer so one flower or leaf fills the frame, in good light, and try again.
        </ThemedText>
        <Button
          label="Take another photo"
          icon="camera-outline"
          onPress={() => router.replace('/scan')}
        />
      </View>
    );
  }

  const match = identification.matches[chosen];
  const others = identification.matches.filter((_, i) => i !== chosen);
  const trail = identification.trail;
  const day =
    identification.spottedOn === manilaToday() ? 'Today' : formatDate(identification.spottedOn);

  async function save() {
    if (!session || !identification) return;
    setSaving(true);
    try {
      await saveFind(session.user.id, identification, chosen);
      haptic.success();
      setSaved(true);
    } catch (error) {
      Alert.alert("Couldn't save", errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: '', headerTransparent: true, headerTintColor: '#FFFFFF' }} />
      <PlantResult
        photo={{ uri: identification.photoUri }}
        match={match}
        note={notes.data?.[match.scientificName]}
        others={others}
        place={trail ? `${trail.name} · ${day}` : day}
        // Picking a runner-up swaps it with the current match.
        onPickOther={
          saved ? undefined : (i) => setChosen(identification.matches.indexOf(others[i]))
        }
        actions={
          saved ? (
            <PopIn>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Saved to My Finds. Go back to My Finds."
                onPress={() => router.back()}
                style={[styles.saved, { backgroundColor: theme.primarySoft }]}>
                <View style={[styles.savedMark, { backgroundColor: theme.primary }]}>
                  <DrawnCheck size={22} delay={120} />
                </View>
                <ThemedText type="bodyStrong" themeColor="onPrimarySoft" style={styles.flex}>
                  Saved to My Finds
                </ThemedText>
                <Icon name="chevron-right" size={22} color="onPrimarySoft" />
              </PressableScale>
            </PopIn>
          ) : (
            <Button label="Save to My Finds" icon="bookmark-outline" busy={saving} onPress={save} />
          )
        }
        footer={
          <Button
            label="Retake photo"
            icon="camera-outline"
            variant="link"
            onPress={() => router.replace('/scan')}
          />
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  centerText: { textAlign: 'center' },
  flex: { flex: 1 },
  saved: {
    minHeight: 52,
    borderRadius: Radius.full,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    paddingLeft: 6,
    paddingRight: Spacing.three,
  },
  savedMark: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
