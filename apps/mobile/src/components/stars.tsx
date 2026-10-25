import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { plural } from '@/lib/format';

/** Five stars, filled to the rating rounded to the nearest star. */
export function Stars({ rating, size = 16 }: { rating: number; size?: number }) {
  const filled = Math.round(rating);
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${rating.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Icon
          key={i}
          name={i <= filled ? 'star' : 'star-outline'}
          size={size}
          color={i <= filled ? 'warm' : 'borderStrong'}
        />
      ))}
    </View>
  );
}

/** "★ 4.8 · 12 reviews", or nothing when there are none. */
export function RatingSummary({
  rating,
  count,
  compact,
}: {
  rating: number | null;
  count: number;
  /** "★ 4.8 (12)", for cards. */
  compact?: boolean;
}) {
  if (!count || rating === null) return null;
  return (
    <View
      style={styles.summary}
      accessible
      accessibilityLabel={`Rated ${rating.toFixed(1)} out of 5, ${plural(count, 'review')}`}>
      <Icon name="star" size={compact ? 14 : 16} color="warm" />
      <ThemedText type="smallStrong" themeColor="textHeading">
        {rating.toFixed(1)}
      </ThemedText>
      <ThemedText type="small" themeColor="textMuted">
        {compact ? `(${count})` : `· ${plural(count, 'review')}`}
      </ThemedText>
    </View>
  );
}

/** Tap a star to pick a rating from 1 to 5. */
export function StarPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <View style={styles.picker} accessibilityRole="radiogroup" accessibilityLabel="Rating">
      {[1, 2, 3, 4, 5].map((i) => (
        <Pressable
          key={i}
          accessibilityRole="radio"
          accessibilityState={{ selected: value === i }}
          accessibilityLabel={plural(i, 'star')}
          hitSlop={4}
          onPress={() => onChange(i)}
          style={({ pressed }) => pressed && styles.pressed}>
          <Icon
            name={i <= value ? 'star' : 'star-outline'}
            size={36}
            color={i <= value ? 'warm' : 'borderStrong'}
          />
        </Pressable>
      ))}
    </View>
  );
}

/** The average of a list of ratings, or null for none. */
export function averageRating(ratings: number[]): number | null {
  return ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  picker: { flexDirection: 'row', gap: 6 },
  pressed: { opacity: 0.7 },
});
