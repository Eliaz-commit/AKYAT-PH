import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, View } from 'react-native';

import { PlantResult } from '@/components/plant-result';
import { ThemedText } from '@/components/themed-text';
import { Button } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { confirm } from '@/lib/confirm';
import { errorMessage } from '@/lib/errors';
import { deleteFind, floraNotes, photoUrls, type PlantMatch } from '@/lib/flora';
import { formatDate } from '@/lib/format';
import { supabase } from '@/lib/supabase';

type StoredMatch = {
  scientific_name: string;
  common_name: string | null;
  family: string | null;
  score: number;
};

async function fetchFind(id: string) {
  const find = must(
    await supabase
      .from('plant_finds')
      .select(
        'id, photo_path, scientific_name, common_name, family, score, other_matches, spotted_on, trail:trails(name)',
      )
      .eq('id', id)
      .single(),
  );
  if (!find) throw new Error('Find not found');
  const others = (find.other_matches as StoredMatch[]).map((m): PlantMatch => ({
    scientificName: m.scientific_name,
    commonName: m.common_name,
    family: m.family,
    score: m.score,
  }));
  const [urls, notes] = await Promise.all([
    photoUrls([find.photo_path]),
    floraNotes([find.scientific_name]),
  ]);
  return { find, others, photo: urls[find.photo_path], note: notes[find.scientific_name] };
}

export default function FindScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const result = useLoader(id ?? null, () => fetchFind(id));
  const [removing, setRemoving] = useState(false);

  if (!result.data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '' }} />
        {result.error ? (
          <ThemedText themeColor="textSecondary">This find couldn&apos;t load.</ThemedText>
        ) : (
          <ActivityIndicator />
        )}
      </View>
    );
  }

  const { find, others, photo, note } = result.data;
  const day = formatDate(find.spotted_on);

  async function remove() {
    const ok = await confirm(
      'Remove this find?',
      'The photo and its identification will be deleted from My Finds.',
      'Remove',
    );
    if (!ok) return;
    setRemoving(true);
    try {
      await deleteFind(find);
      router.back();
    } catch (error) {
      Alert.alert("Couldn't remove", errorMessage(error));
      setRemoving(false);
    }
  }

  return (
    <>
      <Stack.Screen options={{ title: '', headerTransparent: true, headerTintColor: '#FFFFFF' }} />
      <PlantResult
        photo={{ uri: photo ?? '', cacheKey: find.photo_path }}
        match={{
          scientificName: find.scientific_name,
          commonName: find.common_name,
          family: find.family,
          score: find.score,
        }}
        note={note}
        others={others}
        place={find.trail ? `${find.trail.name} · ${day}` : day}
        actions={null}
        footer={
          <Button
            label="Remove from My Finds"
            icon="trash-can-outline"
            variant="danger"
            busy={removing}
            onPress={remove}
          />
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
});
