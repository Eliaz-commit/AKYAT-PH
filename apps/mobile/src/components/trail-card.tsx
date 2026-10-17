import { difficultyBand, difficultyColors } from '@akyatph/ui-tokens';
import { StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type TrailSummary = {
  id: string;
  name: string;
  province: string;
  municipality: string | null;
  masl: number;
  difficulty: number;
  typical_days: number;
  summary: string | null;
};

const BAND_LABEL = { minor: 'Minor', moderate: 'Moderate', major: 'Major' } as const;

export function TrailCard({ trail }: { trail: TrailSummary }) {
  const theme = useTheme();
  const band = difficultyBand(trail.difficulty);
  const place = [trail.municipality, trail.province].filter(Boolean).join(', ');

  return (
    <ThemedView type="backgroundElement" style={[styles.card, { borderColor: theme.border }]}>
      <View style={styles.header}>
        <ThemedText type="smallBold" style={styles.name}>
          {trail.name}
        </ThemedText>
        <Text
          style={[
            styles.badge,
            { color: difficultyColors[band], borderColor: difficultyColors[band] },
          ]}>
          {BAND_LABEL[band].toUpperCase()} {trail.difficulty}/9
        </Text>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {place}
      </ThemedText>
      {trail.summary ? (
        <ThemedText type="small" numberOfLines={3}>
          {trail.summary}
        </ThemedText>
      ) : null}
      <View style={styles.footer}>
        <Text
          style={[styles.chip, { backgroundColor: theme.warmBackground, color: theme.warmText }]}>
          ▲ {trail.masl.toLocaleString('en-PH')} MASL
        </Text>
        <ThemedText type="small" themeColor="textSecondary">
          {trail.typical_days === 1 ? 'Day hike' : `${trail.typical_days} days`}
        </ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  name: {
    flex: 1,
    fontSize: 18,
    lineHeight: 24,
  },
  badge: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    overflow: 'hidden',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.one,
  },
  chip: {
    fontSize: 12,
    fontWeight: '700',
    borderRadius: 999,
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    overflow: 'hidden',
  },
});
