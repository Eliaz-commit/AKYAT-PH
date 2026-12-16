import { manilaToday } from '@akyatph/schemas';
import { difficultyBand, difficultyColors } from '@akyatph/ui-tokens';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EnterItem, PressableScale, Skeleton, haptic } from '@/components/motion';
import { RefreshSprout, TrailCompanion, TrailSprout } from '@/components/nature-motion';
import { NotificationBell } from '@/components/notification-bell';
import { averageRating } from '@/components/stars';
import { ThemedText } from '@/components/themed-text';
import {
  BAND_LABEL,
  DifficultyBadge,
  TrailCard,
  TrailLink,
  TripCard,
  type TrailSummary,
  type TripSummary,
} from '@/components/trail-card';
import { AppHeader, Badge, Button, Icon, LoadError, Notice, type IconName } from '@/components/ui';
import {
  BottomTabInset,
  MaxContentWidth,
  PageGutter,
  Radius,
  Spacing,
  Type,
} from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { TrailImage, hasTrailPhoto } from '@/components/trail-image';
import { useTheme } from '@/hooks/use-theme';
import { BOOKING_STATUS } from '@/lib/booking-status';
import { daysBetween, dateRange } from '@/lib/format';
import { recommend, type Climbed, type Pick } from '@/lib/recommend';
import { useSavedTrails } from '@/lib/saved';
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
        'id, slug, name, mountain, province, municipality, masl, difficulty, typical_days, summary, status, photo_path, expeditions(id, title, start_date, end_date, capacity, seats_taken, price_php, status, operator:operators(name)), reviews(rating)',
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
        trail: { slug: trail.slug, name: trail.name, photo_path: trail.photo_path },
      });
    }
  }
  trips.sort((a, b) => a.start_date.localeCompare(b.start_date));
  return { trails, trips };
}

/** The hiker's soonest trip that's still ahead: held, paid, or checked in. */
async function fetchNextTrip() {
  const rows = must(
    await supabase
      .from('bookings')
      .select(
        'id, status, expedition:expeditions(start_date, end_date, trail:trails(name, slug, photo_path))',
      )
      .in('status', ['held', 'confirmed', 'checked_in']),
  );
  const today = manilaToday();
  return (
    (rows ?? [])
      .filter((b) => b.expedition.end_date >= today)
      .sort((a, b) => a.expedition.start_date.localeCompare(b.expedition.start_date))[0] ?? null
  );
}

/** Trails the hiker finished through AkyatPH, for "Picked for you". */
async function fetchClimbed(): Promise<Climbed[]> {
  // RLS returns only this hiker's bookings.
  const rows =
    must(
      await supabase
        .from('bookings')
        .select('expedition:expeditions(trail:trails(id, name, difficulty, province))')
        .eq('status', 'completed'),
    ) ?? [];
  return rows.map(({ expedition: { trail } }) => ({
    trailId: trail.id,
    name: trail.name,
    difficulty: trail.difficulty,
    province: trail.province,
  }));
}

export default function DiscoverScreen() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const catalog = useLoader('catalog', fetchCatalog);
  const next = useLoader(userId, fetchNextTrip);
  const climbed = useLoader(userId ? `climbed:${userId}` : null, fetchClimbed);
  const saved = useSavedTrails();
  const { reload: reloadNext } = next;
  useFocusEffect(
    useCallback(() => {
      if (userId) reloadNext();
    }, [userId, reloadNext]),
  );
  const offset = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    offset.set(event.contentOffset.y);
  });
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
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
  const cardWidth = Math.min(width, MaxContentWidth) - PageGutter * 2;
  const nextTrip = userId ? next.data : null;
  const showFeatured = !filtered && !expanded && all.length > 1;
  const featured = showFeatured ? featuredTrails(all) : [];
  const picks = userId && !filtered ? recommend(all, climbed.data ?? [], saved.ids) : [];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <Animated.ScrollView
          onScroll={onScroll}
          scrollEventThrottle={16}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={catalog.refreshing}
              onRefresh={() => {
                catalog.refresh();
                if (userId) reloadNext();
              }}
            />
          }>
          <AppHeader
            screen="Discover"
            right={
              <View style={styles.sectionLeft}>
                <RefreshSprout offset={offset} refreshing={catalog.refreshing} />
                <NotificationBell />
              </View>
            }
          />
          <ThemedText type="screenTitle" accessibilityRole="header">
            Discover
          </ThemedText>

          <View style={[styles.search, { backgroundColor: theme.surfaceLow }]}>
            <Icon name="magnify" size={22} color="primary" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search trails or places"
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
            <Pressable
              accessibilityRole="button"
              hitSlop={6}
              accessibilityLabel="Trail filters"
              accessibilityState={{ expanded: filtersOpen }}
              onPress={() => setFiltersOpen(!filtersOpen)}
              style={[styles.filterButton, { borderLeftColor: theme.borderStrong }]}>
              <Icon name="tune-variant" size={22} color={narrowed ? 'success' : 'textHeading'} />
            </Pressable>
          </View>

          {filtersOpen ? (
            <>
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

              <View style={styles.sectionHead}>
                <Button label="Clear" variant="link" size="sm" onPress={clearFilters} />
                <Button
                  label={'Show ' + trails.length + ' ' + (trails.length === 1 ? 'trail' : 'trails')}
                  size="sm"
                  onPress={() => setFiltersOpen(false)}
                />
              </View>
            </>
          ) : null}
          {catalog.loading ? (
            <View style={styles.placeholder}>
              <Skeleton style={styles.skeletonCard} />
              <Skeleton style={styles.skeletonHead} />
              <Skeleton style={styles.skeletonTrip} />
              <Skeleton style={styles.skeletonTrip} />
            </View>
          ) : catalog.error ? (
            <Notice icon="wifi-off" tone="warning" title="Trails couldn't load">
              <LoadError onRetry={catalog.refresh}>Check your connection.</LoadError>
            </Notice>
          ) : (
            <>
              {showFeatured ? (
                <Featured key={cardWidth} cards={featured} width={cardWidth} />
              ) : null}
              <View>
                <View style={styles.sectionHead}>
                  <View style={[styles.sectionLeft, styles.flexShrink]}>
                    <ThemedText type="headline" themeColor="textHeading">
                      {filtered
                        ? 'Matching trails'
                        : expanded || all.length < 2
                          ? 'All trails'
                          : 'More trails'}
                    </ThemedText>
                    {trails.length ? <TrailSprout offset={offset} /> : null}
                  </View>
                  {filtered || all.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      hitSlop={10}
                      onPress={() => {
                        if (filtered) {
                          clearFilters();
                          setExpanded(false);
                        } else setExpanded(!expanded);
                      }}>
                      <ThemedText type="smallStrong" themeColor="primary">
                        {filtered ? 'Reset' : expanded ? 'Show less' : 'See all'}
                      </ThemedText>
                    </Pressable>
                  ) : null}
                </View>
                {trails.length ? (
                  (showFeatured ? moreTrails(all, featured) : trails).map((t) => (
                    <TrailCard trail={t} key={t.id} />
                  ))
                ) : (
                  <View style={styles.emptyTrails}>
                    <TrailCompanion />
                    <ThemedText style={{ textAlign: 'center' }} themeColor="textSecondary">
                      {filtered ? 'No trails match. Try another name or filter.' : 'No trails yet.'}
                    </ThemedText>
                  </View>
                )}
              </View>
              {nextTrip && !filtered ? <NextTripCard trip={nextTrip} /> : null}

              {picks.length ? (
                <>
                  <View style={styles.sectionHead}>
                    <View style={styles.sectionLeft}>
                      <Icon name="creation" size={20} color="primary" />
                      <ThemedText type="headline" themeColor="textHeading">
                        Picked for you
                      </ThemedText>
                    </View>
                  </View>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    style={styles.bleed}
                    contentContainerStyle={styles.carousel}>
                    {picks.map((pick, i) => (
                      <EnterItem key={pick.trail.id} index={i}>
                        <PickCard pick={pick} />
                      </EnterItem>
                    ))}
                  </ScrollView>
                </>
              ) : null}

              <View style={styles.sectionHeadStack}>
                <ThemedText type="headline" themeColor="textHeading">
                  Upcoming departures
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  Guided trips by verified operators, with permits tracked for you
                </ThemedText>
              </View>
              {trips.length ? (
                <Notice icon="medical-bag" title="Medical certificate required">
                  Upload a fit-to-climb certificate for each hiker from your booking.
                </Notice>
              ) : null}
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
        </Animated.ScrollView>
      </SafeAreaView>
    </View>
  );
}

// Keep the first feature and the two quick links on different mountains when possible.
function featuredTrails(trails: TrailSummary[]) {
  const photos = trails.filter(hasTrailPhoto);
  return (photos.length ? photos : trails)
    .slice()
    .sort((a, b) => Number(!!b.nextTrip) - Number(!!a.nextTrip) || a.name.localeCompare(b.name))
    .slice(0, 5);
}

function moreTrails(trails: TrailSummary[], [first, ...others]: TrailSummary[]) {
  const remaining = trails.filter((t) => t.id !== first.id);
  const mountains = new Set([first.mountain]);
  const picks: TrailSummary[] = [];
  for (const trail of [...others, ...remaining]) {
    if (mountains.has(trail.mountain)) continue;
    picks.push(trail);
    mountains.add(trail.mountain);
    if (picks.length === 2) return picks;
  }
  return [...new Set([...picks, ...remaining])].slice(0, 2);
}

function Featured({ cards, width }: { cards: TrailSummary[]; width: number }) {
  const theme = useTheme();
  const ref = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const reduce = useReducedMotion();
  const offset = useSharedValue(0);
  const last = cards.length - 1;
  const onScroll = useAnimatedScrollHandler((event) => {
    offset.set(Math.max(0, Math.min(last * width, event.contentOffset.x)));
  });
  useAnimatedReaction(
    () => Math.round(offset.get() / width),
    (next, prev) => {
      if (next !== prev) scheduleOnRN(setPage, next);
    },
  );
  return (
    <View>
      <Animated.ScrollView
        horizontal
        ref={ref}
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={styles.pager}
        scrollEventThrottle={16}
        onScroll={onScroll}>
        {cards.map((trail, index) => (
          <FeaturedCard key={trail.id} trail={trail} width={width} index={index} offset={offset} />
        ))}
      </Animated.ScrollView>
      {cards.length > 1 ? (
        <View style={styles.dots}>
          {cards.map((t, i) => (
            <Pressable
              key={t.id}
              accessibilityRole="button"
              accessibilityLabel={'Show ' + t.name}
              accessibilityState={{ selected: i === page }}
              onPress={() => ref.current?.scrollTo({ x: i * width, animated: !reduce })}
              style={styles.dotButton}>
              <View
                style={{
                  height: 6,
                  borderRadius: 4,
                  width: i === page ? 18 : 6,
                  backgroundColor: i === page ? theme.primary : theme.borderStrong,
                }}
              />
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** The image trails the swipe slightly. Labels and controls stay fixed to their card. */
function FeaturedCard({
  trail,
  width,
  index,
  offset,
}: {
  trail: TrailSummary;
  width: number;
  index: number;
  offset: SharedValue<number>;
}) {
  const reduce = useReducedMotion();
  const parallax = useAnimatedStyle(() => ({
    transform: [{ translateX: reduce ? 0 : (offset.get() - index * width) * 0.17 }],
  }));
  return <TrailCard trail={trail} width={width} imageStyle={parallax} />;
}

/** The hiker's next climb: a photo card counting down the days. */
function NextTripCard({ trip }: { trip: NonNullable<Awaited<ReturnType<typeof fetchNextTrip>>> }) {
  const { expedition } = trip;
  const days = daysBetween(manilaToday(), expedition.start_date);
  const when = days <= 0 ? 'On the trail now' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  const status = BOOKING_STATUS[trip.status];
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={`Your next climb, ${expedition.trail.name}, ${when}`}
      onPress={() => router.push({ pathname: '/booking/[id]', params: { id: trip.id } })}
      style={styles.nextCard}>
      <TrailImage
        slug={expedition.trail.slug}
        photo={expedition.trail.photo_path}
        scrim
        style={StyleSheet.absoluteFill}
      />
      <View style={styles.nextBody}>
        <View style={styles.nextTop}>
          <View style={styles.nextChip}>
            <Icon name="timer-sand" size={13} color="onPrimary" />
            <ThemedText type="label" style={styles.white}>
              {when.toUpperCase()}
            </ThemedText>
          </View>
          <Badge label={status.label} tone={status.tone} />
        </View>
        <View>
          <ThemedText type="label" style={styles.whiteSoft}>
            YOUR NEXT CLIMB
          </ThemedText>
          <ThemedText type="headline" style={styles.white} numberOfLines={1}>
            {expedition.trail.name}
          </ThemedText>
          <View style={styles.nextFoot}>
            <ThemedText type="small" style={styles.whiteSoft}>
              {dateRange(expedition.start_date, expedition.end_date)}
            </ThemedText>
            <View style={styles.nextLink}>
              <ThemedText type="smallStrong" style={styles.white}>
                Permit & details
              </ThemedText>
              <Icon name="arrow-right" size={16} color="onPrimary" />
            </View>
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

/** A recommended trail: its photo, name, and why it's picked. */
function PickCard({ pick }: { pick: Pick }) {
  const theme = useTheme();
  const { trail } = pick;
  return (
    <TrailLink
      slug={trail.slug}
      accessibilityLabel={`${trail.name}. ${pick.reason}`}
      style={[styles.pick, { backgroundColor: theme.card, borderColor: theme.border }]}>
      <TrailImage slug={trail.slug} photo={trail.photo_path} style={styles.pickPhoto}>
        <View style={styles.pickBadge}>
          <DifficultyBadge difficulty={trail.difficulty} onPhoto />
        </View>
      </TrailImage>
      <View style={styles.pickBody}>
        <ThemedText type="headlineSm" themeColor="textHeading" numberOfLines={1}>
          {trail.name}
        </ThemedText>
        <View style={styles.pickReason}>
          <Icon name="creation" size={14} color="primary" />
          <ThemedText type="small" themeColor="primary" numberOfLines={1} style={styles.flexShrink}>
            {pick.reason}
          </ThemedText>
        </View>
      </View>
    </TrailLink>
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
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[
        styles.chip,
        selected
          ? [styles.chipOn, { backgroundColor: theme.primary }]
          : { backgroundColor: theme.surfaceLow },
      ]}>
      {icon ? (
        <Icon name={icon} size={16} color={tint} />
      ) : dot ? (
        <View style={[styles.chipDot, { backgroundColor: dot }]} />
      ) : null}
      <ThemedText type="smallStrong" themeColor={tint}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: { flex: 1, maxWidth: MaxContentWidth },
  content: {
    paddingHorizontal: PageGutter,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  pager: { flexGrow: 0, borderRadius: Radius.xl, overflow: 'hidden' },
  dots: { flexDirection: 'row', justifyContent: 'center', marginBottom: -13 },
  dotButton: {
    height: 34,
    minWidth: 20,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterButton: { height: 28, justifyContent: 'center', paddingLeft: 12, borderLeftWidth: 1 },
  flexShrink: { flexShrink: 1 },
  pick: {
    width: 248,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  pickPhoto: { height: 116 },
  pickBadge: { padding: Spacing.two },
  pickBody: { padding: Spacing.three - 4, gap: 4 },
  pickReason: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  white: { color: '#FFFFFF' },
  whiteSoft: { color: 'rgba(255, 255, 255, 0.85)' },
  nextCard: {
    height: 168,
    borderRadius: Radius.xl,
    overflow: 'hidden',
    backgroundColor: '#1B4332',
    boxShadow: '0 10px 24px -10px rgba(1, 45, 29, 0.55)',
  },
  nextBody: { flex: 1, padding: Spacing.three, justifyContent: 'space-between' },
  nextTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  nextChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(172, 52, 0, 0.92)',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  nextFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  nextLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    borderRadius: Radius.lg,
    paddingHorizontal: 14,
    minHeight: 52,
  },
  searchInput: { flex: 1, minWidth: 0, ...Type.body, paddingVertical: 12 },
  bleed: { marginHorizontal: -PageGutter, flexGrow: 0 },
  chips: { paddingHorizontal: PageGutter, gap: Spacing.two },
  chipGroup: { flexDirection: 'row', gap: Spacing.two },
  chipDivider: { width: 1, alignSelf: 'stretch', marginVertical: 6 },

  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radius.full,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipOn: { boxShadow: '0 4px 10px -4px rgba(1, 45, 29, 0.5)' },
  placeholder: { gap: Spacing.three, marginTop: Spacing.two },
  skeletonHead: { height: 22, width: '55%', borderRadius: Radius.sm },
  skeletonCard: { height: 228, borderRadius: Radius.xl },
  skeletonTrip: { height: 72 },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  emptyTrails: { alignItems: 'center', paddingVertical: Spacing.three, gap: Spacing.two },
  sectionHeadStack: { gap: 2, marginTop: Spacing.two },
  sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },

  carousel: { paddingHorizontal: PageGutter, gap: Spacing.three, paddingVertical: 8 },
});
