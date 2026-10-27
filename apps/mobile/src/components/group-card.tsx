import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Badge, Card, Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { GroupSummary } from '@/lib/community';
import { plural } from '@/lib/format';

/** A club's initials on a canopy gradient, standing in for a logo. */
export function GroupMark({ name, size = 52 }: { name: string; size?: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <LinearGradient
      colors={['#2D6A4F', '#1B4332', '#012D1D']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.mark, { width: size, height: size, borderRadius: size * 0.3 }]}>
      <ThemedText
        type="headlineSm"
        style={[styles.markText, { fontSize: size * 0.36, lineHeight: size * 0.44 }]}>
        {initials}
      </ThemedText>
    </LinearGradient>
  );
}

/** A hiking group in a list: mark, name, region, size, and how it takes members. */
export function GroupCard({ group, status }: { group: GroupSummary; status?: string }) {
  return (
    <PressableScale
      accessibilityRole="link"
      accessibilityLabel={`${group.name}, ${plural(group.member_count, 'member')}`}
      onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } })}>
      <Card style={styles.card}>
        <GroupMark name={group.name} />
        <View style={styles.body}>
          <View style={styles.nameRow}>
            <ThemedText
              type="headlineSm"
              themeColor="textHeading"
              numberOfLines={1}
              style={styles.shrink}>
              {group.name}
            </ThemedText>
            {group.is_verified ? <Icon name="check-decagram" size={16} color="success" /> : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {[group.home_region, plural(group.member_count, 'member')].filter(Boolean).join(' · ')}
          </ThemedText>
          {group.about ? (
            <ThemedText type="small" themeColor="textMuted" numberOfLines={2}>
              {group.about}
            </ThemedText>
          ) : null}
          <View style={styles.badges}>
            {group.is_verified ? <Badge label="Verified club" tone="success" /> : null}
            {status === 'pending' ? (
              <Badge label="Requested" tone="warning" icon="timer-sand" />
            ) : group.join_policy === 'approval' ? (
              <Badge label="Join by request" />
            ) : (
              <Badge label="Open to all" />
            )}
          </View>
        </View>
        <Icon name="chevron-right" size={22} color="textMuted" />
      </Card>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  mark: { alignItems: 'center', justifyContent: 'center' },
  markText: { color: '#FFFFFF' },
  card: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  body: { flex: 1, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  shrink: { flexShrink: 1 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
});
