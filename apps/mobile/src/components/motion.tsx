import { useEffect, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Radius } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

// Motion for the app, on the rules agreed for it: 150–300 ms ease-out, transform and
// opacity only, only on first load or on a change, and gentler with Reduce Motion on.
// Entrances are plain animated styles run on mount rather than Reanimated's `entering`
// layout animations, which on the web build pin elements with position: absolute.

/** A strong ease-out: quick to respond, soft to land. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const PRESS = { duration: 160, easing: EASE_OUT };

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

const styles = StyleSheet.create({
  skeleton: { borderRadius: Radius.lg },
});
