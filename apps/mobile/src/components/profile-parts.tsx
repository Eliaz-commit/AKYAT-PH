import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { CountUp, EASE_OUT, PopIn, PressableScale, useMotionProgress } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Card, Icon, SectionTitle } from '@/components/ui';
import { Colors, PageGutter, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { badgeProgress } from '@/lib/badges';

type BadgeState = ReturnType<typeof badgeProgress>[number];

const Sunrise = Animated.createAnimatedComponent(Circle);
const landscapeFrame = {
  width: '100%',
  height: '100%',
  viewBox: '0 0 390 118',
  preserveAspectRatio: 'xMidYMax slice',
} as const;

/** A quiet ridgeline shared by the hiker header and the sign-in screen. */
export function ProfileLandscape() {
  const dawn = useMotionProgress(1, 1350);
  const sun = useAnimatedProps(() => ({ cy: 45 + 34 * (1 - dawn.get()) }));
  const hills = useAnimatedStyle(() => ({ transform: [{ translateY: 6 * (1 - dawn.get()) }] }));
  const forest = useAnimatedStyle(() => ({ transform: [{ translateY: 13 * (1 - dawn.get()) }] }));
  return (
    <View style={styles.landscape} accessible={false} pointerEvents="none">
      <LinearGradient colors={['#FFFFFF', '#F0F6F1', '#FFF1D5']} style={StyleSheet.absoluteFill}>
        <Svg {...landscapeFrame} aria-hidden>
          <Path
            d="M80 26q4 -1 7 3 2 -4 7 -4M97 17q3 0 5 3 1 -3 5 -3M103 32q3 -1 5 2 1 -3 4 -3"
            fill="none"
            stroke="#477665"
            strokeWidth={1.4}
            strokeLinecap="round"
          />
          <Sunrise cx={279} animatedProps={sun} r={18} fill="#F7B45F" />
          <Path
            fill="#DCE9E1"
            d="M0 54 40 38 74 53 97 46 107 47 141 30 158 40 164 39 195 52 220 43 244 52 269 50 285 56 308 42 360 54 390 23V118H0Z"
          />
          <Path
            fill="#BDD5C9"
            d="M0 48 33 57 54 50 68 56 77 54 114 67 143 58 159 62 182 52 210 61 238 59 257 65 291 52 306 55 345 33 356 39 366 39 390 52V118H0Z"
          />
        </Svg>
        <Animated.View style={[StyleSheet.absoluteFill, hills]}>
          <Svg {...landscapeFrame} aria-hidden>
            <Path
              fill="#8FB6A4"
              d="M0 47 23 39 36 46 48 47 61 55 75 58 101 71 131 74 159 85 188 80 244 75 277 61 307 68 326 59 337 61 390 40V118H0Z"
            />
            <Path
              fill="#588D79"
              d="M0 53 16 58 36 57 61 66 70 68 96 79 116 83 146 97 193 101 225 94 258 81 280 78 302 70 321 72 357 57 366 58 390 51V118H0Z"
            />
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, forest]}>
          <Svg {...landscapeFrame} aria-hidden>
            <Path
              fill="#2D6957"
              d="M0 76 Q30 74 60 86T123 101L188 118H0Z M205 118L264 102Q294 94 321 94T390 67V118Z"
            />
            <Path
              fill="#174E40"
              d="M0 91 23 96 46 98 79 108 120 118H0Z M272 118 324 108 358 94 390 88V118Z"
            />
            {[
              [4, 97, 1.2],
              [16, 99, 0.7],
              [27, 102, 1.45],
              [40, 102, 0.9],
              [54, 107, 0.62],
              [64, 110, 0.83],
              [76, 112, 0.44],
              [88, 115, 0.55],
              [312, 113, 0.53],
              [324, 110, 0.76],
              [333, 108, 0.44],
              [344, 102, 1.08],
              [354, 100, 0.69],
              [363, 97, 0.95],
              [376, 95, 1.43],
              [389, 94, 0.8],
            ].map(([x, y, scale]) => (
              <Path
                key={x}
                transform={'translate(' + x + ' ' + y + ') scale(' + scale + ')'}
                fill="#174E40"
                d="M0 -29 -4 -18 -2 -19 -6 -12 -3 -13 -8 -5 -1 -7 -1 1 1 1 1 -7 8 -5 3 -13 6 -12 2 -19 4 -18Z"
              />
            ))}
          </Svg>
        </Animated.View>
      </LinearGradient>
    </View>
  );
}

export function ProfileCard({
  name,
  since,
  children,
}: {
  name: string;
  since: string | null;
  children: ReactNode;
}) {
  return (
    <View style={styles.profile}>
      <ProfileLandscape />
      <View style={styles.hikerAvatar}>
        <Avatar name={name} size={76} />
      </View>
      <ThemedText type="title" style={styles.hikerName}>
        {name}
      </ThemedText>
      <View style={styles.hikerMeta}>
        {since ? (
          <ThemedText type="small" themeColor="textSecondary">
            Hiking since {since}
          </ThemedText>
        ) : null}
        {children}
      </View>
    </View>
  );
}

/**
 * Another hiker's card on their public profile: a canopy banner, their public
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
  const stats: { value: number; label: string; format?: (n: number) => string }[] = [
    { value: summits, label: summits === 1 ? 'Summit' : 'Summits' },
    {
      value: distance,
      label: 'Hiked (km)',
      // "0" like the other stats before the first climb; one decimal after.
      format: (n) => (n === 0 ? '0' : n.toFixed(1)),
    },
    { value: gain, label: 'Gain (m)' },
  ];
  return (
    <Card tone="background" style={styles.stats}>
      {stats.map((s, i) => (
        <View key={s.label} style={[styles.stat, i > 0 && styles.statDivider]}>
          <CountUp
            value={s.value}
            format={s.format}
            delay={i * 120}
            type="metric"
            style={styles.statValue}
          />
          <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
            {s.label}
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
  counts: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  landscape: {
    minHeight: 100,
    aspectRatio: 390 / 118,
    marginHorizontal: -PageGutter,
    overflow: 'hidden',
  },
  profile: { marginTop: -12 },
  hikerName: { textAlign: 'center', marginTop: 6 },
  hikerAvatar: {
    alignSelf: 'center',
    padding: 4,
    borderRadius: 50,
    marginTop: -46,
    backgroundColor: Colors.background,
  },
  hikerMeta: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 14,
    minHeight: 36,
  },
  stats: {
    borderWidth: 0,
    gap: 0,
    flexDirection: 'row',
    paddingVertical: Spacing.three + 4,
    paddingHorizontal: 0,
  },
  stat: { flex: 1, alignItems: 'center', gap: 6, paddingHorizontal: Spacing.two },
  statDivider: { borderLeftWidth: 1, borderLeftColor: Colors.border },
  statValue: { fontSize: 26, lineHeight: 30 },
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
