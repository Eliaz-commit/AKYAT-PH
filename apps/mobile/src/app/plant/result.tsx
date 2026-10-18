import { manilaToday } from '@akyatph/schemas';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { PlantResult } from '@/components/plant-result';
import { ThemedText } from '@/components/themed-text';
import { Button, IconTile } from '@/components/ui';
import { Spacing } from '@/constants/theme';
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
            <Button
              label="Saved to My Finds"
              icon="bookmark-check"
              variant="outline"
              onPress={() => router.back()}
            />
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
});
