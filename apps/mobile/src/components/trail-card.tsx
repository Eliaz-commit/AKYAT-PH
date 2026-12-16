import { difficultyBand, difficultyColors } from '@akyatph/ui-tokens';
import { Link, router } from 'expo-router';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { BookmarkButton, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { TrailImage, type PhotoStyle } from '@/components/trail-image';
import { Badge, Button, Card, Icon } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { peso, plural, tripLabel } from '@/lib/format';
import { useSavedTrails } from '@/lib/saved';

export type TrailSummary = {
  id: string;
  slug: string;
  name: string;
  mountain: string;
  province: string;
  municipality: string | null;
  masl: number;
  difficulty: number;
  typical_days: number;
  summary: string | null;
  status: 'open' | 'restricted' | 'closed';
  /** An admin-uploaded cover in the trail-photos bucket. */
  photo_path: string | null;
  /** Earliest bookable trip date (YYYY-MM-DD), if any. */
  nextTrip: string | null;
  /** Lowest price per hiker among bookable trips. */
  fromPrice: number | null;
  /** Average of the trail's visible reviews, and how many there are. */
  rating: number | null;
  reviewCount: number;
};

export type TripSummary = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  price_php: number;
  seatsLeft: number;
  operator: string;
  trail: Pick<TrailSummary, 'slug' | 'name' | 'photo_path'>;
};

export const BAND_LABEL = { minor: 'Minor', moderate: 'Moderate', major: 'Major' } as const;

export function place(trail: { municipality: string | null; province: string }) {
  return [trail.municipality, trail.province].filter(Boolean).join(', ');
}

export function masl(value: number) {
  return `${value.toLocaleString('en-PH')} MASL`;
}

/** "MINOR 3/9" with the band's color. On a photo it sits on a dark pill. */
export function DifficultyBadge({
  difficulty,
  onPhoto,
}: {
  difficulty: number;
  onPhoto?: boolean;
}) {
  const band = difficultyBand(difficulty);
  if (!onPhoto) {
    return <Badge label={`${BAND_LABEL[band]} ${difficulty}/9`} dot={difficultyColors[band]} />;
  }
  return (
    <View style={styles.photoBadge}>
      <View
        style={[
          styles.dot,
          { backgroundColor: band === 'minor' ? '#74C69D' : difficultyColors[band] },
        ]}
      />
      <ThemedText type="label" style={styles.onPhoto}>
        {`${BAND_LABEL[band]} ${difficulty}/9`.toUpperCase()}
      </ThemedText>
    </View>
  );
}

/** Frosted "▲ 2,922 MASL · Bokod, Benguet" chip for the bottom of a photo. */
export function AltitudeChip({ value, where }: { value: number; where?: string }) {
  return (
    <View style={styles.altitude}>
      <Icon name="triangle" size={10} color="accent" />
      <ThemedText type="label" themeColor="accent">
        {masl(value)}
      </ThemedText>
      {where ? (
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.shrink}>
          · {where}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** Keep different routes on the same mountain distinguishable. */
export function routeLabel(trail: { name: string; mountain: string }) {
  return trail.name.startsWith(trail.mountain + ' ')
    ? trail.name.slice(trail.mountain.length).trim().replace(/^via /i, '')
    : '';
}

/** iOS can zoom from the exact pressed card. Other platforms share the
 * photo and sheet entrance on the detail screen. */
export function TrailLink({
  slug,
  style,
  ...props
}: { slug: string } & Omit<ComponentProps<typeof PressableScale>, 'onPress'>) {
  const reduce = useReducedMotion();
  // Link.Trigger merges styles as objects. Flatten arrays before that merge on web.
  return (
    <Link push asChild href={{ pathname: '/trail/[slug]', params: { slug } }}>
      <Link.Trigger withAppleZoom={!reduce}>
        <PressableScale {...props} style={StyleSheet.flatten(style)} accessibilityRole="link" />
      </Link.Trigger>
    </Link>
  );
}

export function TrailCard({
  trail,
  width,
  imageStyle,
}: {
  trail: TrailSummary;
  width?: number;
  imageStyle?: PhotoStyle;
}) {
  const saved = useSavedTrails();
  const isSaved = saved.ids.has(trail.id);
  const theme = useTheme();
  const bookmark = (
    <BookmarkButton
      onPhoto={!!width}
      saved={isSaved}
      onPress={() => saved.toggle(trail.id)}
      label={isSaved ? 'Remove ' + trail.name + ' from saved' : 'Save ' + trail.name}
    />
  );
  const warning =
    trail.status === 'open' ? null : (
      <Badge label={trail.status === 'closed' ? 'Closed' : 'Restricted'} tone="warning" />
    );
  if (!width)
    return (
      <View style={[styles.listRow, { borderBottomColor: theme.border }]}>
        <TrailLink slug={trail.slug} style={styles.listLink}>
          <TrailImage slug={trail.slug} photo={trail.photo_path} style={styles.listPhoto} />
          <View style={styles.tripText}>
            <ThemedText type="headlineSm">{trail.name}</ThemedText>
            <ThemedText type="small" themeColor="textMuted" style={styles.facts}>
              {trail.masl.toLocaleString('en-PH')} m ·{' '}
              {BAND_LABEL[difficultyBand(trail.difficulty)]} ·{' '}
              {trail.typical_days === 1 ? 'Day hike' : trail.typical_days + ' days'}
            </ThemedText>
            {warning}
          </View>
        </TrailLink>
        {bookmark}
      </View>
    );
  const route = routeLabel(trail);
  return (
    <View style={{ width }}>
      <TrailLink slug={trail.slug} accessibilityLabel={trail.name + ', ' + place(trail)}>
        <TrailImage
          slug={trail.slug}
          photo={trail.photo_path}
          scrim
          style={styles.photo}
          imageStyle={imageStyle}>
          <View style={styles.warning}>{warning}</View>
          <View style={styles.titleRow}>
            <View style={styles.tripText}>
              <ThemedText type="display" themeColor="onPrimary" numberOfLines={2}>
                {route ? trail.mountain : trail.name}
              </ThemedText>
              <View style={styles.operator}>
                <Icon name="map-marker-outline" size={16} color="onPrimary" />
                <ThemedText type="small" themeColor="onPrimary" style={styles.shrink}>
                  {[place(trail), route].filter(Boolean).join(' · ')}
                </ThemedText>
              </View>
            </View>
            {trail.rating !== null ? (
              <View style={styles.operator}>
                <Icon name="star" size={17} color="warm" />
                <ThemedText type="smallStrong" themeColor="onPrimary">
                  {trail.rating.toFixed(1)}
                </ThemedText>
              </View>
            ) : null}
          </View>
        </TrailImage>
      </TrailLink>
      <View style={styles.favorite}>{bookmark}</View>
    </View>
  );
}

/** Seats-left tag. Few seats get urgency; full trips go quiet. */
export function SeatsBadge({ left }: { left: number }) {
  const theme = useTheme();
  if (left <= 0) return <Badge label="Full" />;
  if (left <= 3) {
    return (
      <Badge
        label={left === 1 ? 'Last seat!' : `Only ${left} seats left!`}
        tone="danger"
        dot={theme.danger}
      />
    );
  }
  return <Badge label={`${plural(left, 'seat')} open`} dot={theme.success} />;
}

/** Upcoming departure: photo, date, operator, price, seats, and a book button. */
export function TripCard({ trip }: { trip: TripSummary }) {
  const urgent = trip.seatsLeft > 0 && trip.seatsLeft <= 3;
  return (
    <TrailLink slug={trip.trail.slug}>
      <Card style={styles.trip}>
        <View style={styles.tripTop}>
          <TrailImage slug={trip.trail.slug} photo={trip.trail.photo_path} style={styles.thumb} />
          <View style={styles.tripText}>
            <ThemedText type="label" themeColor="primary">
              {tripLabel(trip.start_date, trip.end_date).toUpperCase()}
            </ThemedText>
            <ThemedText type="headlineSm" themeColor="textHeading" numberOfLines={2}>
              {trip.title}
            </ThemedText>
            <View style={styles.operator}>
              <Icon name="check-decagram" size={14} color="success" />
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {trip.operator}
              </ThemedText>
            </View>
          </View>
          <ThemedText type="price" themeColor="textHeading">
            {peso(trip.price_php)}
          </ThemedText>
        </View>
        <View style={styles.tripBottom}>
          <SeatsBadge left={trip.seatsLeft} />
          {trip.seatsLeft > 0 ? (
            <Button
              size="sm"
              variant={urgent ? 'accent' : 'primary'}
              icon={urgent ? 'lightning-bolt' : 'calendar-check-outline'}
              label="Book now"
              onPress={() =>
                router.push({ pathname: '/book/[expeditionId]', params: { expeditionId: trip.id } })
              }
            />
          ) : null}
        </View>
      </Card>
    </TrailLink>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
  },
  listLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  listPhoto: { width: 72, height: 72, borderRadius: 15 },
  facts: { fontSize: 12 },
  photo: { height: 228, borderRadius: Radius.xl, justifyContent: 'flex-end', padding: 19 },
  warning: { position: 'absolute', left: 14, top: 14 },
  favorite: { position: 'absolute', right: 14, top: 14 },
  photoBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(1, 45, 29, 0.85)',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  onPhoto: { color: '#FFFFFF' },
  altitude: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: Radius.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  trip: { gap: Spacing.three },
  tripTop: { flexDirection: 'row', gap: Spacing.three - 4, alignItems: 'flex-start' },
  thumb: { width: 56, height: 56, borderRadius: Radius.md },
  tripText: { flex: 1, gap: 3 },
  operator: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tripBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
