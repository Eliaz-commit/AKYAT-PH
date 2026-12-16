import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewInstance,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedProps,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText, type ThemedTextProps } from '@/components/themed-text';
import { Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Motion for the app: 150–300 ms ease-out for UI, transform and opacity only, only on first
// load or on a change, and gentler with Reduce Motion on. Entrances are plain animated
// styles run on mount rather than Reanimated's `entering` layout animations, which on the
// web build pin elements with position: absolute.

/** A strong ease-out: quick to respond, soft to land. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

/** Draw a fraction on mount and ease from the current value on subsequent updates. */
export function useMotionProgress(target: number, duration: number, delay = 0) {
  const reduce = useReducedMotion();
  const progress = useSharedValue(reduce ? target : 0);
  useEffect(() => {
    progress.set(
      reduce ? target : withDelay(delay, withTiming(target, { duration, easing: EASE_OUT })),
    );
  }, [progress, target, duration, delay, reduce]);
  return progress;
}

const PRESS = { duration: 160, easing: EASE_OUT };

// ── Haptics ─────────────────────────────────────────────────────────────────

/**
 * Taps you can feel, for moments that matter: a save, a confirmed booking, the shutter.
 * Phones only; a failure (no haptic engine, Low Power Mode) is ignored.
 */
export const haptic = {
  /** A light tap: toggles, the shutter. */
  tap: () => feel(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** A firmer tap: the camera shutter. */
  press: () => feel(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** A tick: picking a tab or a filter. */
  select: () => feel(() => Haptics.selectionAsync()),
  /** Something finished well: paid, saved, cleared. */
  success: () => feel(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  /** Something needs attention. */
  warning: () => feel(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
};

function feel(run: () => Promise<void>) {
  if (Platform.OS === 'web') return;
  run().catch(() => {});
}

/**
 * Press feedback: the element scales to 0.97 while held. With Reduce Motion on it dims
 * instead, so the press still shows without anything moving.
 */
export function usePressFeedback() {
  const reduce = useReducedMotion();
  const pressed = useSharedValue(0);
  const style = useAnimatedStyle(() =>
    reduce
      ? { opacity: 1 - 0.25 * pressed.get() }
      : { transform: [{ scale: 1 - 0.03 * pressed.get() }] },
  );
  return {
    style,
    onPressIn: () => pressed.set(withTiming(1, PRESS)),
    onPressOut: () => pressed.set(withTiming(0, PRESS)),
  };
}

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** A Pressable card or row that gives press feedback. */
export function PressableScale({
  style,
  onPressIn,
  onPressOut,
  children,
  ...props
}: Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const press = usePressFeedback();
  return (
    <AnimatedPressable
      {...props}
      onPressIn={(e: GestureResponderEvent) => {
        press.onPressIn();
        onPressIn?.(e);
      }}
      onPressOut={(e: GestureResponderEvent) => {
        press.onPressOut();
        onPressOut?.(e);
      }}
      style={[style, press.style]}>
      {children}
    </AnimatedPressable>
  );
}

/**
 * The index-th item of a list, rising 8 px into place as it fades in when it first mounts,
 * 40 ms after the one before. Only the first six are staggered, so a long list never waits.
 * Pass `animate={false}` for items that should just appear (reached by scrolling, say).
 * With Reduce Motion on it only fades.
 */
export function EnterItem({
  index,
  animate = true,
  style,
  children,
}: {
  index: number;
  animate?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const shown = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    shown.set(
      withDelay(Math.min(index, 5) * 40, withTiming(1, { duration: 240, easing: EASE_OUT })),
    );
  }, [index, shown]);
  const enter = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: reduce ? 0 : (1 - shown.get()) * 8 }],
  }));
  return <Animated.View style={[style, enter]}>{children}</Animated.View>;
}

/**
 * Fades its content in when it mounts. Key it by a value (a status, a stage) and a change
 * swaps the new content in with a 200 ms fade instead of a jump.
 */
export function FadeInView({ children }: { children: ReactNode }) {
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(1, { duration: 200, easing: EASE_OUT }));
  }, [shown]);
  const fade = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return <Animated.View style={fade}>{children}</Animated.View>;
}

/**
 * A placeholder block while content loads, breathing softly. Still with Reduce Motion on.
 */
export function Skeleton({ style }: { style?: StyleProp<ViewStyle> }) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const glow = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    // A slow, even breath reads as "loading"; anything quicker reads as an alert.
    glow.set(
      withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true),
    );
  }, [glow, reduce]);
  const breathe = useAnimatedStyle(() => ({ opacity: 1 - 0.45 * glow.get() }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.skeleton, { backgroundColor: theme.surface }, style, breathe]}
    />
  );
}

/**
 * Content that grows into place from 92% as it fades in: a new find landing in the grid,
 * a badge just earned. With Reduce Motion on it only fades.
 */
export function PopIn({
  delay = 0,
  style,
  children,
}: {
  delay?: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withDelay(delay, withTiming(1, { duration: 280, easing: EASE_OUT })));
  }, [delay, shown]);
  const pop = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ scale: reduce ? 1 : 0.92 + 0.08 * shown.get() }],
  }));
  return <Animated.View style={[style, pop]}>{children}</Animated.View>;
}

// ── Numbers ─────────────────────────────────────────────────────────────────

const whole = (n: number) => Math.round(n).toLocaleString('en-PH');

/**
 * A number that counts up to its value when it first shows, and from the old value to the
 * new one when it changes, easing out so it settles rather than stops. Screen readers hear
 * only the final number. With Reduce Motion on it just shows it.
 */
export function CountUp({
  value,
  format = whole,
  duration = 900,
  delay = 0,
  ...text
}: ThemedTextProps & {
  value: number;
  format?: (n: number) => string;
  duration?: number;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(() => (reduce ? value : 0));
  // Where the next count starts: the number on screen when the value changes.
  const current = useRef(reduce ? value : 0);

  useEffect(() => {
    const start = current.current;
    let frame = 0;
    let began: number | null = null;
    const step = (now: number) => {
      began ??= now + delay;
      const t = reduce || start === value ? 1 : Math.max(0, Math.min(1, (now - began) / duration));
      const eased = 1 - (1 - t) ** 3;
      current.current = start + (value - start) * eased;
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce, duration, delay]);

  return (
    <ThemedText accessibilityLabel={format(value)} {...text}>
      {format(shown)}
    </ThemedText>
  );
}

// ── Controls ────────────────────────────────────────────────────────────────

/** An animated underline indicates the current section. */
export function Segments<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(
    0,
    options.findIndex((o) => o.key === value),
  );
  const at = useSharedValue(index);
  useEffect(() => {
    at.set(withTiming(index, { duration: 280, easing: EASE_OUT }));
  }, [index, at]);
  const segment = width ? width / options.length : 0;
  const thumb = useAnimatedStyle(() => ({
    width: segment,
    transform: [{ translateX: at.get() * segment }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.segments, { borderColor: theme.border }]}>
      {segment ? (
        <Animated.View style={[styles.thumb, { backgroundColor: theme.primary }, thumb]} />
      ) : null}
      {options.map((option, i) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => {
              if (selected) return;
              haptic.select();
              onChange(option.key);
            }}
            style={styles.segment}>
            <SegmentLabel at={at} index={i} label={option.label} />
          </Pressable>
        );
      })}
    </View>
  );
}

function SegmentLabel({
  at,
  index,
  label,
}: {
  at: SharedValue<number>;
  index: number;
  label: string;
}) {
  const theme = useTheme();
  const muted = theme.textSecondary;
  const on = theme.primary;
  const color = useAnimatedStyle(() => {
    // 1 when the thumb sits on this label, 0 once it's a full segment away.
    const near = Math.max(0, 1 - Math.abs(at.get() - index));
    return { color: interpolateColor(near, [0, 1], [muted, on]) };
  });
  return (
    <Animated.Text numberOfLines={1} style={[TypeSmallStrong, color]}>
      {label}
    </Animated.Text>
  );
}

const TypeSmallStrong: TextStyle = {
  fontFamily: 'Inter_600SemiBold',
  fontSize: 13,
  lineHeight: 18,
};

/** A single timeline for the icon and the two leaves. Only a local tap starts it,
 * so restoring saved trails and likes on first load never triggers a burst. */
export function useActionPop() {
  const reduce = useReducedMotion();
  const phase = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(phase.get(), [0, 0.22, 0.68, 1], [1, 1.2, 1, 1]) }],
  }));
  function play(activating: boolean) {
    if (reduce || !activating) {
      phase.set(1);
      return;
    }
    phase.set(0);
    phase.set(withTiming(1, { duration: 460, easing: Easing.linear }));
  }
  return { style, play, phase };
}

export function ActionLeaves({ phase }: { phase: SharedValue<number> }) {
  return (
    <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill, styles.center]}>
      <Fleck phase={phase} side={-1} />
      <Fleck phase={phase} side={1} />
    </View>
  );
}

function Fleck({ phase, side }: { phase: SharedValue<number>; side: 1 | -1 }) {
  const theme = useTheme();
  const style = useAnimatedStyle(() => {
    const t = phase.get();
    const drift = 1 - (1 - t) ** 2;
    return {
      opacity: interpolate(t, [0, 0.18, 0.43, 1], [0, 1, 1, 0]),
      transform: [
        { translateX: side * (6 + 10 * drift) },
        { translateY: -4 - 18 * drift },
        { rotate: side * drift * 60 + 'deg' },
        { scale: 1 - 0.45 * t },
      ],
    };
  });
  return (
    <Animated.View
      style={[styles.fleck, { backgroundColor: side === 1 ? theme.warm : '#75a974' }, style]}
    />
  );
}

/** Trail saves use bookmarks so they stay distinct from community likes. */
export function BookmarkButton({
  saved,
  onPress,
  onPhoto,
  label,
  size = 40,
}: {
  saved: boolean;
  onPress: () => void;
  onPhoto?: boolean;
  /** "Save Mt. Pulag" */
  label: string;
  size?: number;
}) {
  const pop = useActionPop();
  const press = usePressFeedback();
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: saved }}
      hitSlop={6}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onPress={() => {
        pop.play(!saved);
        if (!saved) haptic.success();
        else haptic.tap();
        onPress();
      }}
      style={[
        styles.center,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: onPhoto ? 'rgba(255, 255, 255, 0.95)' : 'transparent',
        },
        press.style,
      ]}>
      {saved ? <ActionLeaves phase={pop.phase} /> : null}
      <Animated.View style={pop.style}>
        <MaterialIcon
          name={saved ? 'bookmark' : 'bookmark-outline'}
          size={size * 0.55}
          color={saved ? 'primary' : 'textSecondary'}
        />
      </Animated.View>
    </AnimatedPressable>
  );
}

// ── Drawn marks ─────────────────────────────────────────────────────────────

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHECK = 'M5 12.5l4.5 4.5L19 7.5';
const CHECK_LENGTH = 21;

/**
 * A check mark that draws itself in, left stroke then right, in 360 ms. Mount it (or key it
 * by a state) when something becomes done. With Reduce Motion on it's simply there.
 */
export function DrawnCheck({
  size = 20,
  color = 'onPrimary',
  strokeWidth = 2.8,
  delay = 0,
}: {
  size?: number;
  color?: ThemeColor;
  strokeWidth?: number;
  delay?: number;
}) {
  const theme = useTheme();
  const reduce = useReducedMotion();
  const drawn = useSharedValue(reduce ? 1 : 0);
  useEffect(() => {
    if (!reduce) drawn.set(withDelay(delay, withTiming(1, { duration: 360, easing: EASE_OUT })));
  }, [delay, drawn, reduce]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LENGTH * (1 - drawn.get()) }));
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <AnimatedPath
        d={CHECK}
        fill="none"
        stroke={theme[color]}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={[CHECK_LENGTH, CHECK_LENGTH]}
        animatedProps={props}
      />
    </Svg>
  );
}

// ── Scroll ──────────────────────────────────────────────────────────────────

/**
 * Tells its content when it first scrolls into view, so an entrance plays where it can be
 * seen rather than off screen: `{(revealed) => <Chart drawn={revealed} />}`. Pass the
 * scroll view's offset and the screen height.
 */
export function ScrollReveal({
  scrollY,
  viewport,
  margin = 80,
  children,
}: {
  scrollY: SharedValue<number>;
  viewport: number;
  margin?: number;
  children: (revealed: boolean) => ReactNode;
}) {
  const ref = useRef<ViewInstance>(null);
  const top = useSharedValue(Number.POSITIVE_INFINITY);
  const [revealed, setRevealed] = useState(false);
  useAnimatedReaction(
    () => scrollY.get() + viewport > top.get() + margin,
    (now, before) => {
      if (now && !before) scheduleOnRN(setRevealed, true);
    },
  );
  const onLayout = () =>
    ref.current?.measureInWindow((_x, y) => {
      // Where it sits in the scrolled content: its place on screen plus the scroll so far.
      top.set(y + scrollY.get());
    });
  return (
    <View ref={ref} onLayout={onLayout}>
      {children(revealed)}
    </View>
  );
}

function MaterialIcon({
  name,
  size,
  color,
}: {
  name: ComponentProps<typeof MaterialCommunityIcons>['name'];
  size: number;
  color: ThemeColor;
}) {
  const theme = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={theme[color]} />;
}

const styles = StyleSheet.create({
  skeleton: { borderRadius: Radius.lg },
  segments: { flexDirection: 'row', borderBottomWidth: 1 },
  thumb: {
    position: 'absolute',
    height: 2.5,
    bottom: -1,
    left: 0,
    borderRadius: Radius.full,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingHorizontal: Spacing.one,
  },
  fleck: {
    position: 'absolute',
    width: 7,
    height: 10,
    borderTopLeftRadius: 7,
    borderBottomRightRadius: 7,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
});
