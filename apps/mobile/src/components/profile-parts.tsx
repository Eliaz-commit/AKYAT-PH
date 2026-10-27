import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { CountUp, EASE_OUT, PopIn, PressableScale } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Badge, Card, Icon, SectionTitle, type IconName } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { badgeProgress } from '@/lib/badges';

type BadgeState = ReturnType<typeof badgeProgress>[number];

/**
 * The hiker's card at the top of Profile: a canopy banner with a rising sun, their
 * avatar over its edge, name, email, and readiness. `children` holds the actions.
 */
export function ProfileCard({
  name,
  email,
  ready,
  since,
  earned,
  children,
}: {
  name: string;
  email: string;
  /** Has the phone and emergency contact a booking needs. */
  ready: boolean;
  /** "Oct 2026", when the account was made. */
  since: string | null;
  /** How many badges they've earned. */
  earned: number;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.identity}>
      <View style={styles.banner}>
        <LinearGradient
          colors={['#2D6A4F', '#1B4332', '#012D1D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Ridges />
        {since ? (
          <View style={styles.sinceChip}>
            <Icon name="hiking" size={13} color="onPrimary" />
            <ThemedText type="label" style={styles.white}>
              {`HIKING SINCE ${since.toUpperCase()}`}
            </ThemedText>
          </View>
        ) : null}
      </View>
      <View style={styles.identityBody}>
        <View style={[styles.avatarRing, { backgroundColor: theme.card }]}>
          <Avatar name={name} size={84} />
          {ready ? (
            <View
              style={[
                styles.avatarCheck,
                { backgroundColor: theme.success, borderColor: theme.card },
              ]}>
              <Icon name="check" size={14} color="onPrimary" />
            </View>
          ) : null}
        </View>
        <View style={styles.nameBlock}>
          <ThemedText type="title" themeColor="textHeading" numberOfLines={2}>
            {name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {email}
          </ThemedText>
        </View>
        <View style={styles.badgeRow}>
          <Badge
            label={ready ? 'Ready to book' : 'Add emergency contact'}
            tone={ready ? 'success' : 'warning'}
            icon={ready ? 'check-circle-outline' : 'alert-outline'}
          />
          {earned ? (
            <Badge label={earned === 1 ? '1 badge' : `${earned} badges`} icon="medal" />
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          Your details fill in every booking, so the permit has what it needs.
        </ThemedText>
        {children}
      </View>
    </Card>
  );
}

/**
 * Another hiker's card on their public profile: the same canopy banner, their public
 * name, bio, and follower counts. `children` holds Follow and the like.
 */
export function PublicProfileCard({
  name,
  bio,
  since,
  followers,
  following,
  verified,
  children,
}: {
  name: string;
  bio: string | null;
  /** "Oct 2026" */
  since: string;
  followers: number;
  following: number;
  /** Has finished a climb through AkyatPH (only known when climbs are shown). */
  verified: boolean;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.identity}>
      <View style={styles.banner}>
        <LinearGradient
          colors={['#2D6A4F', '#1B4332', '#012D1D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <Ridges />
        <View style={styles.sinceChip}>
          <Icon name="hiking" size={13} color="onPrimary" />
          <ThemedText type="label" style={styles.white}>
            {`HIKING SINCE ${since.toUpperCase()}`}
          </ThemedText>
        </View>
      </View>
      <View style={styles.identityBody}>
        <View style={[styles.avatarRing, { backgroundColor: theme.card }]}>
          <Avatar name={name} size={84} tone="accent" />
          {verified ? (
            <View
              style={[
                styles.avatarCheck,
                { backgroundColor: theme.success, borderColor: theme.card },
              ]}>
              <Icon name="check-decagram" size={13} color="onPrimary" />
            </View>
          ) : null}
        </View>
        <View style={styles.nameBlock}>
          <ThemedText type="title" themeColor="textHeading" numberOfLines={2}>
            {name}
          </ThemedText>
          {bio ? <ThemedText themeColor="textSecondary">{bio}</ThemedText> : null}
        </View>
        <View style={styles.counts}>
          <ThemedText type="small" themeColor="textSecondary">
            <ThemedText type="smallStrong" themeColor="textHeading">
              {followers.toLocaleString('en-PH')}
            </ThemedText>{' '}
            {followers === 1 ? 'follower' : 'followers'}
          </ThemedText>
          <ThemedText type="small" themeColor="textMuted">
            ·
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            <ThemedText type="smallStrong" themeColor="textHeading">
              {following.toLocaleString('en-PH')}
            </ThemedText>{' '}
            following
          </ThemedText>
        </View>
        {children}
      </View>
    </Card>
  );
}

const FAR_RIDGE =
  'M0 84 L38 62 L74 74 L128 40 L168 62 L214 30 L258 64 L298 48 L344 72 L400 54 L400 120 L0 120 Z';
const NEAR_RIDGE =
  'M0 100 L52 78 L94 92 L148 68 L204 94 L250 76 L308 98 L358 82 L400 94 L400 120 L0 120 Z';

/** Two ridgelines and a sun that rises behind them when Profile first opens. */
function Ridges() {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const sun = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) sun.set(withDelay(150, withTiming(1, { duration: 900, easing: EASE_OUT })));
  }, [reduce, sun]);
  const rise = useAnimatedStyle(() => ({
    opacity: sun.get(),
    transform: [{ translateY: (1 - sun.get()) * 18 }],
  }));
  return (
    <>
      <Animated.View style={[styles.sun, { backgroundColor: theme.accentBright }, rise]} />
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 400 120"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
        aria-hidden>
        <Path d={FAR_RIDGE} fill="rgba(255, 255, 255, 0.08)" />
        <Path d={NEAR_RIDGE} fill="rgba(116, 198, 157, 0.18)" />
      </Svg>
    </>
  );
}

/** Summits, distance, and climbing from finished trips, counting up as Profile opens. */
export function ClimbStats({
  summits,
  distance,
  gain,
}: {
  summits: number;
  /** Kilometers from jump-off to summit, summed. */
  distance: number;
  /** Meters of climbing, summed. */
  gain: number;
}) {
  const stats: { icon: IconName; value: number; label: string; format?: (n: number) => string }[] =
    [
      { icon: 'image-filter-hdr', value: summits, label: summits === 1 ? 'Summit' : 'Summits' },
      {
        icon: 'map-marker-distance',
        value: distance,
        label: 'Km climbed',
        format: (n) => n.toFixed(1),
      },
      { icon: 'trending-up', value: gain, label: 'Meters gained' },
    ];
  return (
    <Card tone="primary" style={styles.stats}>
      {stats.map((s, i) => (
        <View key={s.label} style={[styles.stat, i > 0 && styles.statDivider]}>
          <View style={styles.statIcon}>
            <Icon name={s.icon} size={18} color="primarySoft" />
          </View>
          <CountUp
            value={s.value}
            format={s.format}
            delay={i * 120}
            type="metric"
            style={styles.statValue}
          />
          <ThemedText type="label" themeColor="primarySoft" style={styles.centerText}>
            {s.label.toUpperCase()}
          </ThemedText>
        </View>
      ))}
    </Card>
  );
}

/** Every summit badge in a sideways shelf, earned ones first. */
export function BadgeShelf({ badges }: { badges: BadgeState[] }) {
  const earned = badges.filter((b) => b.earned).length;
  return (
    <>
      <SectionTitle
        icon="medal-outline"
        right={
          <ThemedText type="smallStrong" themeColor="accent">
            {earned} of {badges.length}
          </ThemedText>
        }>
        Summit badges
      </SectionTitle>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.shelf}>
        {badges.map((badge, i) => (
          <PopIn key={badge.id} delay={Math.min(i, 6) * 50}>
            <BadgeMedal badge={badge} />
          </PopIn>
        ))}
      </ScrollView>
    </>
  );
}

/** A badge as a medal: terracotta when earned, grey with a progress bar while locked. */
function BadgeMedal({ badge }: { badge: BadgeState }) {
  const theme = useTheme();
  const status = badge.earned ? 'Earned' : `${badge.have} of ${badge.need}`;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${badge.name}. ${status}. ${badge.goal}.`}
      onPress={() =>
        Alert.alert(
          badge.name,
          badge.earned
            ? `Earned. ${badge.goal}.`
            : `${badge.goal}. ${badge.have} of ${badge.need} so far.`,
        )
      }
      style={styles.medal}>
      {badge.earned ? (
        <View style={[styles.medalRing, { borderColor: theme.accentSoft }]}>
          <LinearGradient
            colors={[theme.accentBright, theme.accent]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.medalDisc}>
            <Icon name={badge.icon} size={28} color="onPrimary" />
          </LinearGradient>
        </View>
      ) : (
        <View style={[styles.medalRing, styles.medalRingLocked]}>
          <View style={[styles.medalDisc, { backgroundColor: theme.surface }]}>
            <Icon name={badge.icon} size={28} color="textMuted" />
          </View>
          <View style={[styles.lock, { backgroundColor: theme.card, borderColor: theme.surface }]}>
            <Icon name="lock" size={11} color="textMuted" />
          </View>
        </View>
      )}
      <ThemedText
        type="smallStrong"
        themeColor={badge.earned ? 'textHeading' : 'textSecondary'}
        numberOfLines={2}
        style={styles.centerText}>
        {badge.name}
      </ThemedText>
      {badge.earned ? (
        <ThemedText type="label" themeColor="success">
          EARNED
        </ThemedText>
      ) : (
        <View style={[styles.medalTrack, { backgroundColor: theme.surface }]}>
          <View
            style={[
              styles.medalFill,
              { backgroundColor: theme.primary, width: `${(badge.have / badge.need) * 100}%` },
            ]}
          />
        </View>
      )}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  white: { color: '#FFFFFF' },
  centerText: { textAlign: 'center' },
  identity: { padding: 0, gap: 0, overflow: 'hidden' },
  banner: { height: 120, overflow: 'hidden' },
  sun: {
    position: 'absolute',
    top: 28,
    right: 72,
    width: 22,
    height: 22,
    borderRadius: 11,
    boxShadow: '0 0 28px 6px rgba(253, 107, 54, 0.45)',
  },
  sinceChip: {
    position: 'absolute',
    top: Spacing.three - 4,
    left: Spacing.three - 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  identityBody: {
    paddingHorizontal: Spacing.three + 4,
    paddingBottom: Spacing.three + 4,
    gap: Spacing.three - 4,
  },
  nameBlock: { gap: 2, marginTop: -Spacing.one },
  avatarRing: {
    alignSelf: 'flex-start',
    borderRadius: 50,
    padding: 4,
    marginTop: -46,
    boxShadow: '0 6px 16px -6px rgba(1, 45, 29, 0.35)',
  },
  avatarCheck: {
    position: 'absolute',
    right: 2,
    bottom: 4,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  counts: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stats: { flexDirection: 'row', paddingVertical: Spacing.three + 4, paddingHorizontal: 0 },
  stat: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: Spacing.two },
  statDivider: { borderLeftColor: 'rgba(255, 255, 255, 0.15)', borderLeftWidth: 1 },
  statIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  statValue: { color: '#FFFFFF', fontSize: 26, lineHeight: 30 },
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  shelf: { paddingHorizontal: Spacing.three, gap: Spacing.two, paddingVertical: Spacing.one },
  medal: { width: 92, alignItems: 'center', gap: 6 },
  medalRing: { borderWidth: 3, borderRadius: 40, padding: 3 },
  medalRingLocked: { borderColor: 'transparent' },
  medalDisc: {
    width: 62,
    height: 62,
    borderRadius: 31,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lock: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  medalTrack: { width: 48, height: 5, borderRadius: 3, overflow: 'hidden', marginTop: 4 },
  medalFill: { height: '100%', borderRadius: 3 },
});
