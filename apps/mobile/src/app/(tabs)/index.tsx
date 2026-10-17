import { manilaToday } from '@akyatph/schemas';
import { difficultyBand, difficultyColors } from '@akyatph/ui-tokens';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import {
  BAND_LABEL,
  TrailCard,
  TripCard,
  type TrailSummary,
  type TripSummary,
} from '@/components/trail-card';
import { AppHeader, Avatar, Badge, Icon, Notice } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Band = keyof typeof BAND_LABEL;
const BANDS: (Band | 'all')[] = ['all', 'minor', 'moderate', 'major'];
const BAND_RANGE = { minor: '1–3', moderate: '4–6', major: '7–9' } as const;

async function fetchCatalog(): Promise<{ trails: TrailSummary[]; trips: TripSummary[] }> {
  const rows = must(
    await supabase
      .from('trails')
      .select(
        'id, slug, name, province, municipality, masl, difficulty, typical_days, summary, status, expeditions(id, title, start_date, end_date, capacity, seats_taken, price_php, status, operator:operators(name))',
      )
      .eq('is_published', true)
      .order('masl', { ascending: false }),
  );
  const today = manilaToday();
  const trails: TrailSummary[] = [];
  const trips: TripSummary[] = [];
  for (const { expeditions, ...trail } of rows ?? []) {
    // RLS already limits trips to verified operators; keep the ones still open for booking.
    const open = expeditions.filter((e) => e.status === 'published' && e.start_date > today);
    trails.push({
      ...trail,
      nextTrip: open.map((e) => e.start_date).sort()[0] ?? null,
      fromPrice: open.length ? Math.min(...open.map((e) => e.price_php)) : null,
    });
    for (const e of open) {
      trips.push({
        id: e.id,
        title: e.title,
        start_date: e.start_date,
        end_date: e.end_date,
        price_php: e.price_php,
        seatsLeft: e.capacity - e.seats_taken,
        operator: e.operator.name,
        trail: { slug: trail.slug, name: trail.name },
      });
    }
  }
  trips.sort((a, b) => a.start_date.localeCompare(b.start_date));
  return { trails, trips };
}

export default function DiscoverScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { session } = useSession();
  const catalog = useLoader('catalog', fetchCatalog);
  const [query, setQuery] = useState('');
  const [band, setBand] = useState<Band | 'all'>('all');

  const q = query.trim().toLowerCase();
  const trails = (catalog.data?.trails ?? []).filter(
    (t) =>
      (band === 'all' || difficultyBand(t.difficulty) === band) &&
      (!q || `${t.name} ${t.province} ${t.municipality ?? ''}`.toLowerCase().includes(q)),
  );
  const shownSlugs = new Set(trails.map((t) => t.slug));
  const trips = (catalog.data?.trips ?? []).filter(
    (t) =>
      shownSlugs.has(t.trail.slug) ||
      (!!q && band === 'all' && `${t.title} ${t.operator}`.toLowerCase().includes(q)),
  );
  const filtered = !!q || band !== 'all';
  const cardWidth = Math.min(width * 0.8, 320);
  const name = session?.user.user_metadata?.full_name;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl refreshing={catalog.refreshing} onRefresh={catalog.refresh} />
          }>
          <AppHeader
            screen="Discover"
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={session ? 'Your profile' : 'Sign in'}
                onPress={() => router.navigate('/account')}>
                <Avatar name={typeof name === 'string' ? name : ''} size={42} />
              </Pressable>
            }
          />

          <View style={[styles.search, { backgroundColor: theme.surface }]}>
            <Icon name="image-filter-hdr" size={22} color="primary" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Where do you want to summit?"
              placeholderTextColor={theme.textMuted}
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Search trails"
              style={[styles.searchInput, { color: theme.text }]}
            />
            {query ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                hitSlop={8}
                onPress={() => setQuery('')}>
                <Icon name="close-circle" size={20} color="textMuted" />
              </Pressable>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.chips}
            accessibilityRole="radiogroup">
            {BANDS.map((b) => {
              const selected = b === band;
              return (
                <Pressable
                  key={b}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  onPress={() => setBand(b)}
                  style={[
                    styles.chip,
                    { backgroundColor: selected ? theme.primary : theme.surfaceLow },
                  ]}>
                  {b === 'all' ? (
                    <Icon
                      name="tune-variant"
                      size={16}
                      color={selected ? 'onPrimary' : 'textSecondary'}
                    />
                  ) : (
                    <View style={[styles.chipDot, { backgroundColor: difficultyColors[b] }]} />
                  )}
                  <ThemedText
                    type="smallStrong"
                    themeColor={selected ? 'onPrimary' : 'textSecondary'}>
                    {b === 'all' ? 'All levels' : `${BAND_LABEL[b]} ${BAND_RANGE[b]}`}
                  </ThemedText>
                </Pressable>
              );
            })}
          </ScrollView>

          {catalog.loading ? (
            <ActivityIndicator style={styles.loading} />
          ) : catalog.error ? (
            <Notice icon="wifi-off" tone="warning" title="Trails couldn't load">
              Pull down to try again.
            </Notice>
          ) : (
            <>
              <View style={styles.sectionHead}>
                <View style={styles.sectionLeft}>
                  <View style={[styles.pulse, { backgroundColor: theme.accent }]} />
                  <ThemedText type="headline" themeColor="textHeading">
                    {filtered ? 'Matching summits' : 'Featured summits'}
                  </ThemedText>
                </View>
                <ThemedText type="smallStrong" themeColor="accent">
                  {trails.length} {trails.length === 1 ? 'trail' : 'trails'}
                </ThemedText>
              </View>
              {trails.length ? (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  decelerationRate="fast"
                  snapToInterval={cardWidth + Spacing.three}
                  style={styles.bleed}
                  contentContainerStyle={styles.carousel}>
                  {trails.map((t) => (
                    <TrailCard key={t.id} trail={t} width={cardWidth} />
                  ))}
                </ScrollView>
              ) : (
                <ThemedText themeColor="textSecondary">
                  {filtered ? 'No trails match. Try another name or level.' : 'No trails yet.'}
                </ThemedText>
              )}

              <Notice icon="leaf" title="Medical certificate required">
                <Badge label="Important" tone="danger" />
                <ThemedText type="small" themeColor="textSecondary">
                  Parks check a fit-to-climb medical certificate for every hiker. Upload yours from
                  your booking after you book. Leave No Trace on every trail.
                </ThemedText>
              </Notice>

              <View style={styles.sectionHeadStack}>
                <ThemedText type="headline" themeColor="textHeading">
                  Upcoming departures
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Guided trips by verified operators, with permits tracked for you
                </ThemedText>
              </View>
              {trips.length ? (
                trips.map((trip) => <TripCard key={trip.id} trip={trip} />)
              ) : (
                <ThemedText themeColor="textSecondary">
                  {filtered ? 'No departures match.' : 'No trips are open for booking yet.'}
                </ThemedText>
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: { flex: 1, maxWidth: MaxContentWidth },
  content: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  searchInput: { flex: 1, ...Type.body, paddingVertical: 12 },
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  chips: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  loading: { marginTop: Spacing.five },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  sectionHeadStack: { gap: 2, marginTop: Spacing.two },
  sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  pulse: { width: 10, height: 10, borderRadius: 5 },
  carousel: { paddingHorizontal: Spacing.three, gap: Spacing.three, paddingVertical: 4 },
});
