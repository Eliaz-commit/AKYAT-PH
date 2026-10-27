import { difficultyBand, difficultyColors } from '@akyatph/ui-tokens';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { LinearGradient } from 'expo-linear-gradient';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ElevationProfile, km, parseProfile, profileStats } from '@/components/elevation-profile';
import { PostCard } from '@/components/post-card';
import {
  CountUp,
  DrawnCheck,
  EnterItem,
  PressableScale,
  HeartButton,
  haptic,
  ScrollReveal,
} from '@/components/motion';
import { RatingSummary, Stars } from '@/components/stars';
import { ThemedText } from '@/components/themed-text';
import { BAND_LABEL, SeatsBadge, masl, place } from '@/components/trail-card';
import { TrailImage } from '@/components/trail-image';
import {
  Avatar,
  Badge,
  BottomBar,
  Button,
  Card,
  Icon,
  Notice,
  SectionTitle,
  type IconName,
} from '@/components/ui';
import { Fonts, MaxContentWidth, Radius, Shadow, Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import {
  dateParts,
  dateRange,
  formatDate,
  meetingTime,
  peso,
  plural,
  shortDate,
  tripLength,
  weekdayRange,
} from '@/lib/format';
import { loadTrail, packInfo, removePack, savePack } from '@/lib/offline';
import { useSavedTrails } from '@/lib/saved';
import { useSession } from '@/lib/session';
import { useFeed } from '@/hooks/use-feed';
import type { Rating, Review } from '@/lib/trail-data';

const WAYPOINT = {
  jump_off: { label: 'Jump-off', icon: 'flag-outline' },
  ranger_station: { label: 'Ranger station', icon: 'home-outline' },
  camp: { label: 'Camp', icon: 'tent' },
  water: { label: 'Water source', icon: 'water-outline' },
  summit: { label: 'Summit', icon: 'image-filter-hdr' },
  viewpoint: { label: 'Viewpoint', icon: 'binoculars' },
} as const satisfies Record<string, { label: string; icon: IconName }>;

type Stop = { day: number; time: string; activity: string };

/** Itinerary JSON from the operator, keeping only well-formed stops. */
function parseItinerary(value: unknown): Stop[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) =>
    item &&
    typeof item === 'object' &&
    typeof item.day === 'number' &&
    typeof item.activity === 'string'
      ? [
          {
            day: item.day,
            time: typeof item.time === 'string' ? item.time : '',
            activity: item.activity,
          },
        ]
      : [],
  );
}

export default function TrailScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const {
    data: loaded,
    error,
    loading,
    refreshing,
    refresh,
    reload,
  } = useLoader(slug ?? null, () => loadTrail(slug));
  const data = loaded?.data ?? null;
  const offlineSince = loaded?.offlineSince ?? null;
  const [picked, setPicked] = useState<string | null>(null);
  const saved = useSavedTrails();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const logs = useFeed(data ? { trailId: data.trail.id } : null, userId);
  const reduce = useReducedMotion();
  const { height: viewport } = useWindowDimensions();
  const headerHeight = useHeaderHeight();
  const heroHeight = 300 + insets.top;

  // The photo stretches when the page is pulled down and drifts at half speed when it
  // scrolls up; a green bar with the trail's name fades in as the photo leaves.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  const heroMotion = useAnimatedStyle(() => {
    const y = scrollY.get();
    if (reduce) return {};
    return y < 0
      ? { transform: [{ translateY: y / 2 }, { scale: 1 - y / heroHeight }] }
      : { transform: [{ translateY: y * 0.45 }] };
  });
  const heroTextMotion = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [0, heroHeight * 0.45], [1, 0], Extrapolation.CLAMP),
  }));
  const barFrom = heroHeight - headerHeight - 90;
  const barMotion = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [barFrom, barFrom + 60], [0, 1], Extrapolation.CLAMP),
  }));
  const barTitleMotion = useAnimatedStyle(() => {
    const t = interpolate(scrollY.get(), [barFrom + 30, barFrom + 90], [0, 1], Extrapolation.CLAMP);
    return { opacity: t, transform: [{ translateY: reduce ? 0 : (1 - t) * 8 }] };
  });

  if (loading || error || !data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <Stack.Screen options={{ title: '' }} />
        {loading ? (
          <ActivityIndicator />
        ) : (
          <ThemedText themeColor="textSecondary">
            {error
              ? "This trail couldn't load, and it isn't saved for offline. Try again with signal."
              : 'Trail not found.'}
          </ThemedText>
        )}
      </View>
    );
  }

  const { trail, trips, reviews, trailRating, operatorRating } = data;
  const band = difficultyBand(trail.difficulty);
  const trip =
    trips.find((t) => t.id === picked) ?? trips.find((t) => t.capacity > t.seats_taken) ?? null;
  const seatsLeft = trip ? trip.capacity - trip.seats_taken : 0;
  const itinerary = trip ? parseItinerary(trip.itinerary) : [];
  const days = [...new Set(itinerary.map((s) => s.day))].sort((a, b) => a - b);
  const profile = parseProfile(trail.elevation_profile);
  const climb = profile.length ? profileStats(profile) : null;
  const toSummit = [
    climb ? km(climb.km) : null,
    trail.hours_to_summit ? `${trail.hours_to_summit} hrs` : null,
  ].filter(Boolean);

  const stats: { icon: IconName; label: string; value: string; dot?: string }[] = [
    {
      icon: 'signal-cellular-2',
      label: 'Difficulty',
      value: `${BAND_LABEL[band]} ${trail.difficulty}/9`,
      dot: difficultyColors[band],
    },
    { icon: 'triangle-outline', label: 'Elevation', value: masl(trail.masl) },
    ...(climb
      ? [
          {
            icon: 'trending-up' as const,
            label: 'Elevation gain',
            value: `+${climb.gain.toLocaleString('en-PH')} m`,
          },
        ]
      : []),
    {
      icon: 'calendar-range',
      label: 'Duration',
      value: trail.typical_days === 1 ? 'Day hike' : `${trail.typical_days} days`,
    },
    ...(toSummit.length
      ? [{ icon: 'clock-outline' as const, label: 'To summit', value: toSummit.join(' · ') }]
      : []),
    ...(trail.trail_class
      ? [{ icon: 'stairs-up' as const, label: 'Trail class', value: trail.trail_class }]
      : []),
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: '', headerTransparent: true, headerTintColor: '#FFFFFF' }} />
      <Animated.ScrollView
        style={styles.scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor="#FFFFFF"
            progressViewOffset={insets.top}
          />
        }>
        <Animated.View style={[styles.hero, { height: heroHeight }, heroMotion]}>
          <TrailImage
            slug={trail.slug}
            photo={trail.photo_path}
            scrim
            style={StyleSheet.absoluteFill}>
            <LinearGradient
              colors={['rgba(0, 0, 0, 0.35)', 'rgba(0, 0, 0, 0)']}
              style={[styles.topScrim, { height: insets.top + 56 }]}
            />
          </TrailImage>
          <Animated.View style={[styles.heroText, heroTextMotion]}>
            <View style={styles.heroTitle}>
              <Badge
                label={tripLabelFor(trail.typical_days)}
                tone="accent"
                icon="image-filter-hdr"
              />
              <ThemedText type="display" style={styles.white}>
                {trail.name}
              </ThemedText>
              <View style={styles.row}>
                <Icon name="map-marker-outline" size={16} color="onPrimary" />
                <ThemedText type="small" style={styles.whiteSoft}>
                  {place(trail)} · {masl(trail.masl)}
                </ThemedText>
              </View>
            </View>
            <HeartButton
              onPhoto
              size={46}
              saved={saved.ids.has(trail.id)}
              onPress={() => saved.toggle(trail.id)}
              label={
                saved.ids.has(trail.id) ? `Remove ${trail.name} from saved` : `Save ${trail.name}`
              }
            />
          </Animated.View>
        </Animated.View>

        <View style={[styles.sheet, { backgroundColor: theme.background }]}>
          <View style={styles.content}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.bleed}
              contentContainerStyle={styles.stats}>
              {stats.map((s, i) => (
                <EnterItem key={s.label} index={i}>
                  <View
                    style={[
                      styles.stat,
                      Shadow.card,
                      { backgroundColor: theme.card, borderColor: theme.border },
                    ]}>
                    {s.dot ? (
                      <View style={[styles.statDot, { backgroundColor: s.dot }]} />
                    ) : (
                      <Icon name={s.icon} size={18} color="primary" />
                    )}
                    <View>
                      <ThemedText type="label" themeColor="textMuted">
                        {s.label.toUpperCase()}
                      </ThemedText>
                      <ThemedText type="smallStrong" themeColor="textHeading">
                        {s.value}
                      </ThemedText>
                    </View>
                  </View>
                </EnterItem>
              ))}
            </ScrollView>

            {offlineSince ? (
              <Notice icon="cloud-off-outline" tone="warning" title="You're offline">
                {`Showing the copy saved ${shortDate(offlineSince)}. Pull down to refresh when you have signal.`}
              </Notice>
            ) : (
              <OfflineToggle data={data} onChanged={reload} />
            )}

            {trail.status !== 'open' ? (
              <Notice
                icon="alert-outline"
                tone="warning"
                title={trail.status === 'closed' ? 'Trail closed' : 'Trail restricted'}>
                Check with the operator before booking. Parks close trails for weather,
                rehabilitation, or fire risk.
              </Notice>
            ) : null}

            <Notice icon="medical-bag" tone="danger" title="Medical certificate required">
              Every hiker needs a fit-to-climb certificate before the climb. Upload it from your
              booking once you&apos;ve booked.
            </Notice>

            {trail.summary ? (
              <Card>
                <ThemedText type="headlineSm" themeColor="textHeading">
                  About this trail
                </ThemedText>
                <ThemedText themeColor="textSecondary">{trail.summary}</ThemedText>
                {trail.source_url ? (
                  <ThemedText
                    type="smallStrong"
                    themeColor="success"
                    accessibilityRole="link"
                    onPress={() => Linking.openURL(trail.source_url!)}>
                    Trail facts from PinoyMountaineer ↗
                  </ThemedText>
                ) : null}
              </Card>
            ) : null}

            {profile.length ? (
              <ScrollReveal scrollY={scrollY} viewport={viewport}>
                {(revealed) => (
                  <ElevationProfile points={profile} waypoints={trail.waypoints} drawn={revealed} />
                )}
              </ScrollReveal>
            ) : null}

            {trail.waypoints.length ? (
              <Card style={styles.route}>
                <View style={styles.spread}>
                  <View style={styles.row}>
                    <Icon name="map-marker-path" size={22} color="textHeading" />
                    <ThemedText type="headline" themeColor="textHeading">
                      On the trail
                    </ThemedText>
                  </View>
                  <Badge label={`${trail.waypoints.length} stops`} />
                </View>
                {trail.waypoints.map((w, i) => {
                  const kind = WAYPOINT[w.kind];
                  const last = i === trail.waypoints.length - 1;
                  const summit = w.kind === 'summit';
                  return (
                    <View key={w.id} style={styles.waypoint}>
                      <View style={styles.rail}>
                        <View
                          style={[
                            styles.stop,
                            { backgroundColor: summit ? theme.accent : theme.primarySoft },
                          ]}>
                          <Icon
                            name={kind.icon}
                            size={16}
                            color={summit ? 'onPrimary' : 'onPrimarySoft'}
                          />
                        </View>
                        {!last ? (
                          <View style={[styles.line, { backgroundColor: theme.primarySoft }]} />
                        ) : null}
                      </View>
                      <View style={styles.stopText}>
                        <ThemedText type="bodyStrong" themeColor="textHeading">
                          {w.name}
                        </ThemedText>
                        <ThemedText type="small" themeColor={summit ? 'accent' : 'textMuted'}>
                          {[
                            i === 0 ? `Start · ${kind.label}` : kind.label,
                            w.km_from_start ? km(w.km_from_start) : null,
                            w.elevation_m !== null
                              ? `${w.elevation_m.toLocaleString('en-PH')} m`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </ThemedText>
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : null}

            <SectionTitle
              icon="calendar-month-outline"
              right={
                trips.length ? (
                  <ThemedText type="smallStrong" themeColor="accent">
                    {plural(trips.length, 'trip')}
                  </ThemedText>
                ) : undefined
              }>
              Choose a departure
            </SectionTitle>
            {trips.length === 0 ? (
              <ThemedText themeColor="textSecondary">
                No trips are open for booking yet. Pull down to check again.
              </ThemedText>
            ) : (
              trips.map((t) => {
                const left = t.capacity - t.seats_taken;
                const full = left <= 0;
                const selected = t.id === trip?.id;
                const start = dateParts(t.start_date);
                return (
                  <Pressable
                    key={t.id}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, disabled: full }}
                    disabled={full}
                    onPress={() => {
                      if (selected) return;
                      haptic.select();
                      setPicked(t.id);
                    }}
                    style={[
                      styles.departure,
                      {
                        backgroundColor: selected ? theme.surfaceHigh : theme.card,
                        borderColor: selected ? theme.primary : theme.border,
                      },
                      !selected && Shadow.card,
                      full && styles.full,
                    ]}>
                    <View
                      style={[
                        styles.dateTile,
                        { backgroundColor: selected ? theme.primary : theme.surface },
                      ]}>
                      <ThemedText
                        type="label"
                        themeColor={selected ? 'onPrimary' : 'textSecondary'}>
                        {start.month.toUpperCase()}
                      </ThemedText>
                      <ThemedText
                        type="headline"
                        themeColor={selected ? 'onPrimary' : 'textHeading'}>
                        {String(start.day).padStart(2, '0')}
                      </ThemedText>
                    </View>
                    <View style={styles.departureText}>
                      <ThemedText
                        type="bodyStrong"
                        themeColor="textHeading"
                        style={full && styles.strike}>
                        {dateRange(t.start_date, t.end_date)} (
                        {weekdayRange(t.start_date, t.end_date)})
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                        {t.title} · {tripLength(t.start_date, t.end_date)}
                      </ThemedText>
                    </View>
                    <View style={styles.departureEnd}>
                      <SeatsBadge left={left} />
                      {selected ? (
                        <View style={[styles.radio, { backgroundColor: theme.primary }]}>
                          <DrawnCheck key={t.id} size={16} />
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.radio,
                            styles.radioOff,
                            { borderColor: theme.borderStrong },
                          ]}
                        />
                      )}
                    </View>
                  </Pressable>
                );
              })
            )}

            {trip ? (
              <>
                <Card style={styles.operatorCard}>
                  <View style={styles.row}>
                    <Avatar name={trip.operator.name} size={48} />
                    <View style={styles.flex}>
                      <ThemedText type="headlineSm" themeColor="textHeading">
                        {trip.operator.name}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textMuted">
                        Tour operator for this trip
                      </ThemedText>
                    </View>
                    <RatingSummary
                      rating={operatorRating[trip.operator_id]?.rating ?? null}
                      count={operatorRating[trip.operator_id]?.count ?? 0}
                      compact
                    />
                  </View>
                  <Badge label="Verified operator" tone="success" icon="check-decagram" />
                  {trip.meeting_point ? (
                    <View style={[styles.meeting, { backgroundColor: theme.surfaceLow }]}>
                      <Icon name="map-marker-radius-outline" size={20} color="primary" />
                      <View style={styles.flex}>
                        <ThemedText type="smallStrong">{trip.meeting_point}</ThemedText>
                        <ThemedText type="small" themeColor="textSecondary">
                          {trip.meeting_at
                            ? `Assembly ${meetingTime(trip.meeting_at)}`
                            : 'Assembly point'}
                        </ThemedText>
                      </View>
                    </View>
                  ) : null}
                </Card>

                {days.length ? (
                  <>
                    <SectionTitle icon="calendar-text-outline">Day by day</SectionTitle>
                    {days.map((day, i) => {
                      const last = i === days.length - 1 && days.length > 1;
                      return (
                        <Card key={day} style={styles.day}>
                          <View style={styles.row}>
                            <View
                              style={[
                                styles.dayNumber,
                                { backgroundColor: last ? theme.accentBright : theme.primary },
                              ]}>
                              <ThemedText type="smallStrong" themeColor="onPrimary">
                                {String(day).padStart(2, '0')}
                              </ThemedText>
                            </View>
                            <ThemedText type="headlineSm" themeColor="textHeading">
                              Day {day}
                            </ThemedText>
                          </View>
                          {itinerary
                            .filter((s) => s.day === day)
                            .map((s, j) => (
                              <View key={j} style={styles.stopRow}>
                                <View style={[styles.time, { backgroundColor: theme.accentSoft }]}>
                                  <ThemedText type="label" themeColor="onAccentSoft">
                                    {s.time || '—'}
                                  </ThemedText>
                                </View>
                                <ThemedText themeColor="textSecondary" style={styles.flex}>
                                  {s.activity}
                                </ThemedText>
                              </View>
                            ))}
                        </Card>
                      );
                    })}
                  </>
                ) : null}

                {trip.inclusions.length ? (
                  <>
                    <SectionTitle icon="clipboard-check-outline">What&apos;s included</SectionTitle>
                    <Card>
                      {trip.inclusions.map((item) => (
                        <View key={item} style={styles.included}>
                          <Icon name="check" size={20} color="success" />
                          <ThemedText style={styles.flex}>{item}</ThemedText>
                        </View>
                      ))}
                    </Card>
                  </>
                ) : null}
              </>
            ) : null}

            <Reviews reviews={reviews} summary={trailRating} />

            <SectionTitle
              icon="image-multiple-outline"
              right={
                <ThemedText
                  type="smallStrong"
                  themeColor="accent"
                  accessibilityRole="button"
                  onPress={() => router.push(userId ? '/post/new' : '/account')}>
                  Share yours
                </ThemedText>
              }>
              Summit logs
            </SectionTitle>
            {logs.posts.length ? (
              logs.posts
                .slice(0, 3)
                .map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    liked={logs.liked.has(post.id)}
                    userId={userId}
                    onChanged={logs.reload}
                  />
                ))
            ) : (
              <ThemedText themeColor="textSecondary">
                {logs.loading
                  ? 'Loading summit logs…'
                  : 'No summit logs from this trail yet. Climbed it? Share how it went.'}
              </ThemedText>
            )}
          </View>
        </View>
      </Animated.ScrollView>

      <Animated.View
        pointerEvents="none"
        style={[
          styles.bar,
          { height: headerHeight, paddingTop: insets.top, backgroundColor: theme.primary },
          barMotion,
        ]}>
        <Animated.Text numberOfLines={1} style={[styles.barTitle, barTitleMotion]}>
          {trail.name}
        </Animated.Text>
      </Animated.View>

      <BottomBar>
        <View style={styles.flex}>
          <ThemedText type="label" themeColor="textMuted">
            PRICE PER HIKER
          </ThemedText>
          {trip ? (
            <>
              <View style={styles.priceRow}>
                <CountUp
                  value={trip.price_php}
                  format={peso}
                  duration={500}
                  type="metric"
                  themeColor="textHeading"
                />
                <ThemedText type="small" themeColor="textMuted">
                  / person
                </ThemedText>
              </View>
              <ThemedText type="small" themeColor="textSecondary">
                {plural(seatsLeft, 'seat')} left
              </ThemedText>
            </>
          ) : (
            <ThemedText type="bodyStrong" themeColor="textSecondary">
              No open trips yet
            </ThemedText>
          )}
        </View>
        <Button
          label="Book now"
          variant="accent"
          iconRight="calendar-check"
          disabled={!trip || seatsLeft <= 0}
          onPress={() =>
            trip &&
            router.push({ pathname: '/book/[expeditionId]', params: { expeditionId: trip.id } })
          }
        />
      </BottomBar>
    </View>
  );
}

/** Reviews from hikers who went, newest first. */
function Reviews({ reviews, summary }: { reviews: Review[]; summary: Rating }) {
  const theme = useTheme();
  return (
    <>
      <SectionTitle
        icon="star-outline"
        right={<RatingSummary rating={summary.rating} count={summary.count} />}>
        Reviews
      </SectionTitle>
      {reviews.length === 0 ? (
        <ThemedText themeColor="textSecondary">
          No reviews yet. Hikers can review a trip on this trail once they&apos;ve climbed it.
        </ThemedText>
      ) : (
        reviews.map((r) => (
          <Card key={r.id}>
            <View style={styles.spread}>
              <Stars rating={r.rating} />
              <ThemedText type="small" themeColor="textMuted">
                {shortDate(r.created_at)}
              </ThemedText>
            </View>
            {r.body ? <ThemedText>{r.body}</ThemedText> : null}
            <ThemedText type="small" themeColor="textMuted">
              <ThemedText type="smallStrong" themeColor="textHeading">
                {r.author_name}
              </ThemedText>
              {r.expedition
                ? ` · ${r.expedition.title}, ${formatDate(r.expedition.start_date)}`
                : ''}
              {r.operator ? ` · with ${r.operator.name}` : ''}
            </ThemedText>
            {r.operator_reply ? (
              <View style={[styles.reply, { backgroundColor: theme.surfaceLow }]}>
                <ThemedText type="smallStrong" themeColor="textHeading">
                  Reply from {r.operator?.name ?? 'the operator'}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {r.operator_reply}
                </ThemedText>
              </View>
            ) : null}
          </Card>
        ))
      )}
    </>
  );
}

/** Save for offline, or the saved state with the option to remove it. */
function OfflineToggle({
  data,
  onChanged,
}: {
  data: Parameters<typeof savePack>[0];
  onChanged: () => void;
}) {
  const theme = useTheme();
  const info = packInfo(data.trail.slug);
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={
        info ? 'Saved for offline. Remove the offline copy.' : 'Save this trail for offline'
      }
      onPress={() => {
        if (info) removePack(data.trail.slug);
        else if (savePack(data)) haptic.success();
        else Alert.alert("Couldn't save", 'Your phone is out of space for offline trails.');
        onChanged();
      }}
      style={[styles.offline, { backgroundColor: info ? theme.primarySoft : theme.surfaceLow }]}>
      <View style={[styles.offlineIcon, { backgroundColor: info ? theme.primary : theme.card }]}>
        {info ? (
          <DrawnCheck key={info.savedAt} size={18} />
        ) : (
          <Icon name="download-outline" size={18} color="primary" />
        )}
      </View>
      <View style={styles.flex}>
        <ThemedText type="smallStrong" themeColor={info ? 'onPrimarySoft' : 'textHeading'}>
          {info ? `Saved for offline · ${shortDate(info.savedAt)}` : 'Save for offline'}
        </ThemedText>
        <ThemedText type="small" themeColor={info ? 'onPrimarySoft' : 'textSecondary'}>
          {info
            ? 'Opens without signal. Tap to remove.'
            : 'Stops, elevation, itinerary, and meeting point without signal'}
        </ThemedText>
      </View>
    </PressableScale>
  );
}

function tripLabelFor(days: number) {
  return days === 1 ? 'Day hike' : `${days}-day climb`;
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center' },
  scroll: { width: '100%' },
  scrollContent: { paddingBottom: 140, alignItems: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  hero: { width: '100%', overflow: 'hidden', backgroundColor: '#1B4332' },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0 },
  heroText: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    bottom: Spacing.four + Spacing.four,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.three,
  },
  heroTitle: { flex: 1, gap: Spacing.two },
  sheet: {
    width: '100%',
    alignItems: 'center',
    marginTop: -Spacing.four,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.one,
  },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    paddingHorizontal: 64,
  },
  barTitle: {
    fontFamily: Fonts.headline,
    fontSize: 17,
    lineHeight: 22,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  offline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    borderRadius: Radius.lg,
    padding: Spacing.three - 4,
  },
  offlineIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOff: { borderWidth: 2 },
  white: { color: '#FFFFFF' },
  whiteSoft: { color: 'rgba(255, 255, 255, 0.92)' },
  content: {
    width: '100%',
    maxWidth: MaxContentWidth,
    padding: Spacing.three,
    gap: Spacing.three,
  },
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  stats: { paddingHorizontal: Spacing.three, gap: Spacing.two, paddingVertical: 4 },
  stat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two + 2,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  statDot: { width: 10, height: 10, borderRadius: 5, marginHorizontal: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  flex: { flex: 1 },
  route: { gap: Spacing.three },
  waypoint: { flexDirection: 'row', gap: Spacing.three },
  rail: { alignItems: 'center', width: 32 },
  stop: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  line: { width: 2, flex: 1, minHeight: 14, marginVertical: 2 },
  stopText: { flex: 1, paddingBottom: Spacing.two, paddingTop: 5 },
  departure: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    borderRadius: Radius.lg,
    borderWidth: 1.5,
    padding: Spacing.three - 4,
  },
  full: { opacity: 0.5 },
  strike: { textDecorationLine: 'line-through' },
  dateTile: {
    width: 52,
    height: 56,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  departureText: { flex: 1, gap: 2 },
  departureEnd: { alignItems: 'flex-end', gap: 6 },
  operatorCard: { gap: Spacing.three - 4 },
  meeting: {
    flexDirection: 'row',
    gap: Spacing.three - 4,
    alignItems: 'center',
    borderRadius: Radius.md,
    padding: Spacing.three - 4,
  },
  day: { gap: Spacing.three - 4 },
  dayNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopRow: { flexDirection: 'row', gap: Spacing.three - 4, alignItems: 'flex-start' },
  time: {
    borderRadius: Radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 54,
    alignItems: 'center',
    marginTop: 2,
  },
  included: { flexDirection: 'row', gap: Spacing.three - 4, alignItems: 'flex-start' },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  reply: { borderRadius: Radius.md, padding: Spacing.three - 4, gap: 2, marginTop: Spacing.one },
});
