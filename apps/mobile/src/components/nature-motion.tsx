import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { DrawnCheck, useMotionProgress } from '@/components/motion';
import { Colors } from '@/constants/theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);

function Sprout({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48" aria-hidden>
      <Path
        d="M24 42Q26 27 19 22M24 35Q24 25 34 18"
        stroke={Colors.primary}
        strokeWidth={2.5}
        strokeLinecap="round"
        fill="none"
      />
      <Path d="M24 30Q6 32 4 13Q24 14 24 30" fill="#7fa878" />
      <Path d="M25 28Q22 8 44 6Q43 26 25 28" fill="#2c694f" />
    </Svg>
  );
}

/** The leaves lean with the first few rows of scrolling and settle there. */
export function TrailSprout({ offset }: { offset: SharedValue<number> }) {
  const reduce = useReducedMotion();
  const lean = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: reduce
          ? '0deg'
          : interpolate(offset.get(), [0, 240], [-20, 14], Extrapolation.CLAMP) + 'deg',
      },
    ],
  }));
  return (
    <Animated.View style={[{ transformOrigin: 'bottom center' }, lean]}>
      <Sprout size={22} />
    </Animated.View>
  );
}

/** Keep the platform refresh gesture and spinner. iOS also exposes the distance pulled.
 * Android holds the offset at zero, so the sprout grows when refresh starts there. */
export function RefreshSprout({
  offset,
  refreshing,
}: {
  offset: SharedValue<number>;
  refreshing: boolean;
}) {
  const reduce = useReducedMotion();
  const growth = useMotionProgress(refreshing ? 1 : 0, refreshing ? 400 : 180);
  const style = useAnimatedStyle(() => {
    const pull = interpolate(offset.get(), [-66, -8], [1, 0], Extrapolation.CLAMP);
    const t = Math.max(pull, growth.get());
    return {
      opacity: t,
      transform: [{ scale: reduce ? 1 : 0.25 + 0.75 * t }],
    };
  });
  return (
    <Animated.View style={style} pointerEvents="none">
      <Sprout size={30} />
    </Animated.View>
  );
}

function Leaves() {
  return (
    <G stroke={Colors.primary} strokeWidth={2} strokeLinecap="round">
      <Path d="M96 105Q43 118 25 68Q76 58 96 105" fill="#9ec6a5" />
      <Path d="M89 105Q112 61 165 66Q142 115 89 105" fill="#397759" />
      <Path d="M94 106Q75 86 42 77" fill="none" />
      <Path d="M91 106Q118 83 147 74" stroke="#d7e8ce" fill="none" />
    </G>
  );
}

/** One peek and a blink. Staying mounted keeps typing in a fruitless search quiet. */
export function TrailCompanion() {
  const reduce = useReducedMotion();
  const peek = useMotionProgress(1, 620, 120);
  const blink = useSharedValue(1);
  useEffect(() => {
    if (reduce) return;
    blink.set(
      withDelay(
        1000,
        withSequence(withTiming(0.08, { duration: 70 }), withTiming(1, { duration: 105 })),
      ),
    );
  }, [blink, reduce]);
  const head = useAnimatedStyle(() => ({
    transform: [{ translateY: 44 * (1 - peek.get()) }],
  }));
  const eyes = useAnimatedStyle(() => ({ transform: [{ scaleY: blink.get() }] }));
  return (
    <View aria-hidden pointerEvents="none" style={styles.companion}>
      <Animated.View style={[StyleSheet.absoluteFill, head]}>
        <Svg width={114} height={72} viewBox="0 0 190 120">
          <Path
            d="M72 63Q45 67 51 34Q69 35 76 49M116 49Q125 34 141 34Q148 63 120 64"
            fill="#deb180"
            stroke="#543d2d"
            strokeWidth={2.6}
          />
          <Path
            d="M62 70C59 24 131 24 129 70Q129 93 95 95Q63 92 62 70"
            fill="#c58d58"
            stroke="#543d2d"
            strokeWidth={2.6}
          />
          <Path d="M66 64 Q76 41 95 56Q116 40 126 65Q126 88 96 93Q64 86 66 64" fill="#ffe5ba" />
          <Path d="m92 76q3.5 -3 7 0l-3.5 3Z" fill="#523425" />
        </Svg>
        <Animated.View style={[styles.eyes, eyes]}>
          <Svg width={36} height={16} viewBox="65 52 60 26">
            {[81, 110].map((x) => (
              <G key={x}>
                <Circle cx={x} cy={65} r={12} fill="#382d25" />
                <Circle cx={x - 3} cy={61} r={3.6} fill="white" />
                <Circle cx={x + 3} cy={68} r={1.6} fill="#f2b35d" />
              </G>
            ))}
          </Svg>
        </Animated.View>
      </Animated.View>
      <Svg width={114} height={72} viewBox="0 0 190 120">
        <Path d="m151 34 2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill={Colors.warm} />
        <Path d="M0 71H51Q78 75 95 93Q116 74 141 71H190V120H0Z" fill={Colors.background} />
        <Leaves />
      </Svg>
    </View>
  );
}

function Petal({ index }: { index: number }) {
  const open = useMotionProgress(1, 520, index * 50);
  const props = useAnimatedProps(() => {
    const length = 0.1 + 0.9 * open.get();
    return {
      d: `M0 0 C${-28 * length} ${-23 * length} ${-11 * length} ${-45 * length} 0 ${-45 * length} C${14 * length} ${-45 * length} ${26 * length} ${-24 * length} 0 0Z`,
    };
  });
  return (
    <G rotation={index * 45}>
      <AnimatedPath animatedProps={props} fill="#fffef9" stroke="#39765a" strokeWidth={2.2} />
    </G>
  );
}

export function BadgeBloom() {
  return (
    <Svg width={112} height={72} viewBox="0 0 190 120" aria-hidden>
      <Leaves />
      <Path d="M94 102Q97 84 95 61" fill="none" stroke={Colors.primary} strokeWidth={3} />
      <G x={95} y={61}>
        {Array.from({ length: 8 }, (_, i) => (
          <Petal key={i} index={i} />
        ))}
        <Circle r={12} fill="#ffde86" />
        <Circle r={7} fill="#ed9b40" />
      </G>
    </Svg>
  );
}

const ridgeLength = 112;
export function BookingMark() {
  const progress = useMotionProgress(1, 630);
  const line = useAnimatedProps(() => ({ strokeDashoffset: ridgeLength * (1 - progress.get()) }));
  return (
    <View style={styles.mark} aria-hidden>
      <Svg width={78} height={54} viewBox="0 0 78 54">
        <AnimatedPath
          d="M3 40L22 17Q24 15 26 17L31 23L45 5Q47 3 49 5L75 40"
          fill="none"
          stroke={Colors.primary}
          strokeWidth={3}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={[ridgeLength, ridgeLength]}
          animatedProps={line}
        />
      </Svg>
      <View style={styles.check}>
        <DrawnCheck size={23} delay={400} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  companion: { alignSelf: 'center', width: 114, height: 72, overflow: 'hidden' },
  eyes: { position: 'absolute', left: 39, top: 31, width: 36, height: 16 },
  mark: { width: 78, height: 54, alignItems: 'center' },
  check: {
    position: 'absolute',
    bottom: 0,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderColor: Colors.primarySoft,
    borderWidth: 3,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
