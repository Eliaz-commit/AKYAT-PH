import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TrailCard, type TrailSummary } from '@/components/trail-card';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { supabase } from '@/lib/supabase';

async function fetchTrails() {
  const { data, error } = await supabase
    .from('trails')
    .select('id, name, province, municipality, masl, difficulty, typical_days, summary')
    .eq('is_published', true)
    .order('masl', { ascending: false });
  return { trails: (data ?? []) as TrailSummary[], failed: Boolean(error) };
}

export default function DiscoverScreen() {
  const [trails, setTrails] = useState<TrailSummary[] | null>(null);
  const [error, setError] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const apply = useCallback((result: Awaited<ReturnType<typeof fetchTrails>>) => {
    setError(result.failed);
    if (!result.failed) setTrails(result.trails);
  }, []);

  useEffect(() => {
    let active = true;
    fetchTrails().then((result) => {
      if (active) apply(result);
    });
    return () => {
      active = false;
    };
  }, [apply]);

  const onRefresh = async () => {
    setRefreshing(true);
    apply(await fetchTrails());
    setRefreshing(false);
  };

  return (
    <ThemedView style={styles.container}>
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <FlatList
          data={trails ?? []}
          keyExtractor={(t) => t.id}
          renderItem={({ item }) => <TrailCard trail={item} />}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          ListHeaderComponent={
            <ThemedView style={styles.header}>
              <ThemedText type="subtitle">Find your next climb</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Guided trips by verified operators, with permits tracked for you.
              </ThemedText>
            </ThemedView>
          }
          ListEmptyComponent={
            error ? (
              <ThemedText themeColor="textSecondary">
                Trails couldn&apos;t load. Pull down to try again.
              </ThemedText>
            ) : trails === null ? (
              <ActivityIndicator />
            ) : (
              <ThemedText themeColor="textSecondary">No trails yet.</ThemedText>
            )
          }
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: { flex: 1, maxWidth: MaxContentWidth },
  list: {
    padding: Spacing.three,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.three,
  },
  header: { gap: Spacing.one, marginBottom: Spacing.two },
});
