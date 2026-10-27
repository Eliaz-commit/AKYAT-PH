import { difficultyBand, difficultyColors } from '@akyatph/ui-tokens';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { HeartButton, PressableScale } from '@/components/motion';
import { RatingSummary } from '@/components/stars';
import { ThemedText } from '@/components/themed-text';
import { TrailImage } from '@/components/trail-image';
import { Badge, Button, Card, Icon } from '@/components/ui';
import { Radius, Shadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate, peso, plural, tripLabel } from '@/lib/format';
import { useSavedTrails } from '@/lib/saved';

export type TrailSummary = {
  id: string;
  slug: string;
  name: string;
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

/** Featured summit card: photo, difficulty, altitude, and the next trip. */
export function TrailCard({ trail, width }: { trail: TrailSummary; width: number }) {
  const theme = useTheme();
  const saved = useSavedTrails();
  const isSaved = saved.ids.has(trail.id);
  const where = place(trail);

  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={`${trail.name}, ${where}`}
      onPress={() => router.push({ pathname: '/trail/[slug]', params: { slug: trail.slug } })}
      style={[
        styles.card,
        Shadow.card,
        { width, backgroundColor: theme.card, borderColor: theme.border },
      ]}>
      <TrailImage slug={trail.slug} photo={trail.photo_path} style={styles.photo}>
        <View style={styles.photoTop}>
          <View style={styles.photoBadges}>
            <DifficultyBadge difficulty={trail.difficulty} onPhoto />
            {trail.status !== 'open' ? (
              <Badge
                label={trail.status === 'closed' ? 'Closed' : 'Restricted'}
                tone="accent"
                icon="alert-outline"
              />
            ) : null}
          </View>
          <HeartButton
            onPhoto
            size={36}
            saved={isSaved}
            onPress={() => saved.toggle(trail.id)}
            label={isSaved ? `Remove ${trail.name} from saved` : `Save ${trail.name}`}
          />
        </View>
        <View style={styles.photoBottom}>
          <AltitudeChip value={trail.masl} where={where} />
        </View>
      </TrailImage>
      <View style={styles.body}>
        <View style={styles.titleRow}>
          <ThemedText
            type="headline"
            themeColor="textHeading"
            numberOfLines={1}
            style={styles.shrink}>
            {trail.name}
          </ThemedText>
          <RatingSummary rating={trail.rating} count={trail.reviewCount} compact />
        </View>
        {trail.summary ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {trail.summary}
          </ThemedText>
        ) : null}
        <View style={[styles.shelf, { backgroundColor: theme.surfaceLow }]}>
          {trail.nextTrip && trail.fromPrice !== null ? (
            <>
              <View>
                <ThemedText type="small" themeColor="textMuted">
                  Next trip
                </ThemedText>
                <ThemedText type="smallStrong">{formatDate(trail.nextTrip)}</ThemedText>
              </View>
              <View style={styles.end}>
                <ThemedText type="bodyStrong" themeColor="accent">
                  {peso(trail.fromPrice)}
                </ThemedText>
                <ThemedText type="small" themeColor="textMuted">
                  / person
                </ThemedText>
              </View>
            </>
          ) : (
            <ThemedText type="small" themeColor="textMuted">
              No trips scheduled yet
            </ThemedText>
          )}
        </View>
      </View>
    </PressableScale>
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
    <PressableScale
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/trail/[slug]', params: { slug: trip.trail.slug } })}>
      <Card style={styles.trip}>
        <View style={styles.tripTop}>
          <TrailImage slug={trip.trail.slug} photo={trip.trail.photo_path} style={styles.thumb} />
          <View style={styles.tripText}>
            <ThemedText type="label" themeColor="accent">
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
          <ThemedText type="price" themeColor="accent">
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
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  shrink: { flexShrink: 1 },
  card: {
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  photo: { height: 204 },
  photoTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.two,
    padding: Spacing.three - 4,
  },
  photoBadges: { flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  photoBottom: {
    position: 'absolute',
    left: Spacing.three - 4,
    right: Spacing.three - 4,
    bottom: Spacing.three - 4,
    flexDirection: 'row',
  },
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
  body: { padding: Spacing.three, gap: 6 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  shelf: {
    marginTop: Spacing.two,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three - 4,
    paddingVertical: Spacing.two + 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  end: { alignItems: 'flex-end' },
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
