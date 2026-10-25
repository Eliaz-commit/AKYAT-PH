import { manilaToday } from '@akyatph/schemas';
import { difficultyBand, difficultyColors } from '@akyatph/ui-tokens';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnterItem, Skeleton } from '@/components/motion';
import { NotificationBell } from '@/components/notification-bell';
import { averageRating } from '@/components/stars';
import { ThemedText } from '@/components/themed-text';
import {
  BAND_LABEL,
  TrailCard,
  TripCard,
  type TrailSummary,
  type TripSummary,
} from '@/components/trail-card';
import { AppHeader, Avatar, Badge, Button, Icon, Notice, type IconName } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

type Band = keyof typeof BAND_LABEL;
const BANDS: (Band | 'all')[] = ['all', 'minor', 'moderate', 'major'];
const BAND_RANGE = { minor: '1–3', moderate: '4–6', major: '7–9' } as const;

/** Summit height bands, in meters above sea level. */
const HEIGHTS = {
  low: { label: 'Under 1,000 m', min: 0, max: 1000 },
  mid: { label: '1,000–2,000 m', min: 1000, max: 2000 },
  high: { label: '2,000 m+', min: 2000, max: Infinity },
} as const;
type Height = keyof typeof HEIGHTS;

/** Provinces in the catalog, the busiest first. */
function provincesOf(trails: TrailSummary[]): string[] {
  const counts = new Map<string, number>();
  for (const t of trails) counts.set(t.province, (counts.get(t.province) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([p]) => p);
}

async function fetchCatalog(): Promise<{ trails: TrailSummary[]; trips: TripSummary[] }> {
  const rows = must(
    await supabase
      .from('trails')
      .select(
        'id, slug, name, province, municipality, masl, difficulty, typical_days, summary, status, expeditions(id, title, start_date, end_date, capacity, seats_taken, price_php, status, operator:operators(name)), reviews(rating)',
      )
      .eq('is_published', true)
      .order('masl', { ascending: false }),
  );
  const today = manilaToday();
  const trails: TrailSummary[] = [];
  const trips: TripSummary[] = [];
  for (const { expeditions, reviews, ...trail } of rows ?? []) {
    // RLS already limits trips to verified operators; keep the ones still open for booking.
    const open = expeditions.filter((e) => e.status === 'published' && e.start_date > today);
    trails.push({
      ...trail,
      nextTrip: open.map((e) => e.start_date).sort()[0] ?? null,
      fromPrice: open.length ? Math.min(...open.map((e) => e.price_php)) : null,
      // RLS leaves out hidden reviews.
      rating: averageRating(reviews.map((r) => r.rating)),
      reviewCount: reviews.length,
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
  const [province, setProvince] = useState<string | null>(null);
  const [height, setHeight] = useState<Height | null>(null);

  const all = catalog.data?.trails ?? [];
  const provinces = provincesOf(all);
  const q = query.trim().toLowerCase();
  const narrowed = band !== 'all' || !!province || !!height;
  const trails = all.filter(
    (t) =>
      (band === 'all' || difficultyBand(t.difficulty) === band) &&
      (!province || t.province === province) &&
      (!height || (t.masl >= HEIGHTS[height].min && t.masl < HEIGHTS[height].max)) &&
      (!q || `${t.name} ${t.province} ${t.municipality ?? ''}`.toLowerCase().includes(q)),
  );
  const shownSlugs = new Set(trails.map((t) => t.slug));
  const trips = (catalog.data?.trips ?? []).filter(
    (t) =>
      shownSlugs.has(t.trail.slug) ||
      (!!q && !narrowed && `${t.title} ${t.operator}`.toLowerCase().includes(q)),
  );
  const filtered = !!q || narrowed;
  const clearFilters = () => {
    setQuery('');
    setBand('all');
    setProvince(null);
    setHeight(null);
  };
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
              <View style={styles.headerRight}>
                <NotificationBell />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={session ? 'Your profile' : 'Sign in'}
                  onPress={() => router.navigate('/account')}>
                  <Avatar name={typeof name === 'string' ? name : ''} size={42} />
                </Pressable>
              </View>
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

          {provinces.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.bleed}
              contentContainerStyle={styles.chips}>
              <View
                style={styles.chipGroup}
                accessibilityRole="radiogroup"
                accessibilityLabel="Region">
                <Chip
                  label="Anywhere"
                  icon="map-marker-outline"
                  selected={!province}
                  onPress={() => setProvince(null)}
                />
                {provinces.map((p) => (
                  <Chip
                    key={p}
                    label={p}
                    selected={p === province}
                    onPress={() => setProvince(p === province ? null : p)}
                  />
                ))}
              </View>
            </ScrollView>
          ) : null}

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.chips}>
            <View
              style={styles.chipGroup}
              accessibilityRole="radiogroup"
              accessibilityLabel="Difficulty">
              {BANDS.map((b) => (
                <Chip
                  key={b}
                  label={b === 'all' ? 'All levels' : `${BAND_LABEL[b]} ${BAND_RANGE[b]}`}
                  icon={b === 'all' ? 'tune-variant' : undefined}
                  dot={b === 'all' ? undefined : difficultyColors[b]}
                  selected={b === band}
                  onPress={() => setBand(b)}
                />
              ))}
            </View>
            <View style={[styles.chipDivider, { backgroundColor: theme.border }]} />
            <View
              style={styles.chipGroup}
              accessibilityRole="radiogroup"
              accessibilityLabel="Summit height">
              {(Object.keys(HEIGHTS) as Height[]).map((h) => (
                <Chip
                  key={h}
                  label={HEIGHTS[h].label}
                  icon="elevation-rise"
                  selected={h === height}
                  onPress={() => setHeight(h === height ? null : h)}
                />
              ))}
            </View>
          </ScrollView>

          {catalog.loading ? (
            <View style={styles.placeholder}>
              <Skeleton style={styles.skeletonHead} />
              <View style={styles.skeletonRow}>
                <Skeleton style={[styles.skeletonCard, { width: cardWidth }]} />
                <Skeleton style={[styles.skeletonCard, { width: cardWidth }]} />
              </View>
              <Skeleton style={styles.skeletonHead} />
              <Skeleton style={styles.skeletonTrip} />
              <Skeleton style={styles.skeletonTrip} />
            </View>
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
                  {trails.map((t, i) => (
                    <EnterItem key={t.id} index={i}>
                      <TrailCard trail={t} width={cardWidth} />
                    </EnterItem>
                  ))}
                </ScrollView>
              ) : filtered ? (
                <View style={styles.empty}>
                  <ThemedText themeColor="textSecondary">
                    No trails match. Try another name or filter.
                  </ThemedText>
                  <Button label="Clear filters" variant="link" size="sm" onPress={clearFilters} />
                </View>
              ) : (
                <ThemedText themeColor="textSecondary">No trails yet.</ThemedText>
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
                trips.map((trip, i) => (
                  <EnterItem key={trip.id} index={i}>
                    <TripCard trip={trip} />
                  </EnterItem>
                ))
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

/** A filter pill. Tapping the selected one again clears it where the group allows. */
function Chip({
  label,
  icon,
  dot,
  selected,
  onPress,
}: {
  label: string;
  icon?: IconName;
  dot?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const tint = selected ? 'onPrimary' : 'textSecondary';
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.surfaceLow }]}>
      {icon ? (
        <Icon name={icon} size={16} color={tint} />
      ) : dot ? (
        <View style={[styles.chipDot, { backgroundColor: dot }]} />
      ) : null}
      <ThemedText type="smallStrong" themeColor={tint}>
        {label}
      </ThemedText>
    </Pressable>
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
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2 },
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
  chipGroup: { flexDirection: 'row', gap: Spacing.two },
  chipDivider: { width: 1, alignSelf: 'stretch', marginVertical: 6 },
  empty: { alignItems: 'flex-start', gap: Spacing.one },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  placeholder: { gap: Spacing.three, marginTop: Spacing.two },
  skeletonHead: { height: 22, width: '55%', borderRadius: Radius.sm },
  skeletonRow: { flexDirection: 'row', gap: Spacing.three, overflow: 'hidden' },
  skeletonCard: { height: 300 },
  skeletonTrip: { height: 150 },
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
