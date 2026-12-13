import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { shortDate } from '@/lib/format';
import { listPacks, removePack, type PackInfo } from '@/lib/offline';

/** Trails saved on this phone for use without signal. */
export function OfflinePacks() {
  const theme = useTheme();
  const [packs, setPacks] = useState<PackInfo[]>([]);
  useFocusEffect(
    useCallback(() => {
      setPacks(listPacks());
    }, []),
  );

  return (
    <View style={styles.content}>
      <ThemedText type="small" themeColor="textSecondary">
        {packs.length
          ? 'These open on this phone without signal. Trails of trips you book are saved for you.'
          : 'Save a trail from its page to open it without signal. Trails of trips you book are saved for you.'}
      </ThemedText>
      {packs.map((p) => (
        <View key={p.slug} style={[styles.pack, { borderTopColor: theme.border }]}>
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push({ pathname: '/trail/[slug]', params: { slug: p.slug } })}
            style={styles.flex}>
            <ThemedText type="bodyStrong" themeColor="textHeading" numberOfLines={1}>
              {p.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textMuted">
              Saved {shortDate(p.savedAt)}
            </ThemedText>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove ${p.name} from this phone`}
            hitSlop={8}
            onPress={() => {
              removePack(p.slug);
              setPacks(listPacks());
            }}>
            <Icon name="trash-can-outline" size={20} color="textMuted" />
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { gap: Spacing.three },
  flex: { flex: 1 },
  pack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three - 4,
  },
});
