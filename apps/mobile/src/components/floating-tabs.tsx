import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from 'react';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { EASE_OUT, haptic } from '@/components/motion';
import { Pressable, View, StyleSheet, useWindowDimensions, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { ThemedText } from './themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function FloatingTabs() {
  return (
    <Tabs>
      <TabSlot style={{ flex: 1 }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="mountains">Discover</TabButton>
          </TabTrigger>
          <TabTrigger name="community" href="/community" asChild>
            <TabButton icon="group">Community</TabButton>
          </TabTrigger>
          <TabTrigger name="flora" href="/flora" asChild>
            <TabButton icon="leaf">Flora</TabButton>
          </TabTrigger>
          <TabTrigger name="bookings" href="/bookings" asChild>
            <TabButton icon="ticket">Bookings</TabButton>
          </TabTrigger>
          <TabTrigger name="account" href="/account" asChild>
            <TabButton icon="profile">Profile</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

// Use the wide silhouettes of the native iOS symbols on other platforms.
const outlines = {
  mountains:
    'M2 21 11 8q1-1.4 2 0l4 5M10 21 24 3q1-1.3 2 0l13 18H2 M7 14l4-2 3 2 2-1 M19 10l3 1 3-2 3 2 3-1',
  group:
    'M10 21c0-9 20-9 20 0Z M21 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10 M7 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M35 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M7 21H1q0-6 9-5 M35 21h6q0-6-9-5',
  leaf: 'M11 3c6 5 20-3 19 12C17 23 8 15 11 3Z M17 9c4 4 13 1 15 12',
  ticket: 'M11 3h20q0 3 3 3v12q-3 0-3 3H11q0-3-3-3V6q3 0 3-3Z M13 7h16v10H13Z M16 8v8 M26 8v8',
  profile: 'M21 1.8a10.2 10.2 0 1 0 .01 0Z',
};

type Bounds = { x: number; width: number };
const SelectTab = createContext<(bounds: Bounds) => void>(() => {});

function TabButton({
  children,
  isFocused,
  icon,
  ref,
  ...props
}: TabTriggerSlotProps & { icon: keyof typeof outlines }) {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const select = useContext(SelectTab);
  const [bounds, setBounds] = useState<Bounds | null>(null);
  const reduce = useReducedMotion();
  const lift = useSharedValue(0);
  const previous = useRef(isFocused);
  useLayoutEffect(() => {
    if (isFocused && bounds) select(bounds);
  }, [bounds, isFocused, select]);
  useEffect(() => {
    if (isFocused && previous.current === false) {
      haptic.select();
      if (!reduce)
        lift.set(
          withSequence(
            withTiming(1, { duration: 100, easing: EASE_OUT }),
            withSpring(0, { damping: 15, stiffness: 300, mass: 0.55 }),
          ),
        );
    } else if (!isFocused) lift.set(0);
    previous.current = isFocused;
  }, [isFocused, lift, reduce]);
  const iconMotion = useAnimatedStyle(() => ({
    transform: [{ translateY: -2 * lift.get() }, { scale: 1 + 0.075 * lift.get() }],
  }));
  const color = isFocused ? theme.primary : '#14151A';
  return (
    <Pressable
      {...props}
      // expo-router 58 still types this ref as the View component; at runtime it's the
      // host instance Pressable expects (React Native 0.88's stricter types).
      ref={ref as Ref<ViewInstance> | undefined}
      accessibilityLabel={typeof children === 'string' ? children : undefined}
      onLayout={(event) => {
        const { x, width } = event.nativeEvent.layout;
        setBounds({ x, width });
        props.onLayout?.(event);
      }}
      accessibilityRole="tab"
      accessibilityState={{ selected: Boolean(isFocused) }}
      style={({ pressed }) => [
        styles.tab,
        icon === 'group' && { flex: 1.24 },
        pressed && styles.pressed,
      ]}>
      <View style={styles.tabInner}>
        <Animated.View style={iconMotion}>
          <Svg viewBox="0 0 42 24" width={44} height={24} aria-hidden>
            <Path
              d={outlines[icon]}
              fill="none"
              stroke={color}
              strokeWidth={1.85}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {icon === 'profile' ? (
              <>
                <Circle cx={21} cy={9.5} r={3.7} fill={color} />
                <Path d="M13.5 19Q21 10.6 28.5 19Q21 26 13.5 19" fill={color} />
              </>
            ) : null}
          </Svg>
        </Animated.View>
        <ThemedText
          type="smallStrong"
          numberOfLines={1}
          maxFontSizeMultiplier={1.1}
          adjustsFontSizeToFit
          style={{ color, fontSize: width ? Math.min(11, width / 33) : 11, lineHeight: 15 }}>
          {children}
        </ThemedText>
      </View>
    </Pressable>
  );
}

function CustomTabList(props: TabListProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // Measure the actual triggers so the pill follows deep links and the wider Community tab.
  const reduce = useReducedMotion();
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const placed = useRef(false);
  const select = useCallback(
    (bounds: Bounds) => {
      const slide = placed.current && !reduce;
      const timing = { duration: 280, easing: EASE_OUT };
      x.set(slide ? withTiming(bounds.x, timing) : bounds.x);
      width.set(slide ? withTiming(bounds.width, timing) : bounds.width);
      placed.current = true;
    },
    [reduce, x, width],
  );
  const indicator = useAnimatedStyle(() => ({
    width: width.get(),
    transform: [{ translateX: x.get() }],
  }));
  return (
    <View
      {...props}
      pointerEvents="box-none"
      style={[styles.tabListContainer, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={[styles.innerContainer, { borderColor: theme.borderStrong }]}>
        <Animated.View pointerEvents="none" style={[styles.selected, indicator]} />
        <SelectTab.Provider value={select}>{props.children}</SelectTab.Provider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    paddingHorizontal: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    padding: 4,
    backgroundColor: 'rgba(251,252,254,0.98)',
    boxShadow: '0 4px 18px rgba(18,44,32,0.10)',
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    justifyContent: 'space-between',
    maxWidth: 540,
  },
  tab: { flex: 1 },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    minHeight: 54,
    borderRadius: Radius.full,
  },
  selected: {
    position: 'absolute',
    left: 0,
    top: 4,
    bottom: 4,
    borderRadius: Radius.full,
    backgroundColor: '#E6E9ED',
  },
  pressed: { opacity: 0.7 },
});
