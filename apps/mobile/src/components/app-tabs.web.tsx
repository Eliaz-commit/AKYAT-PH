import {
  Tabs,
  TabList,
  TabTrigger,
  TabSlot,
  TabTriggerSlotProps,
  TabListProps,
} from 'expo-router/ui';
import type { Ref } from 'react';
import { Pressable, View, StyleSheet, type ViewInstance } from 'react-native';

import { ThemedText } from './themed-text';
import { Icon, type IconName } from './ui';

import { MaxContentWidth, Radius, Shadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export default function AppTabs() {
  return (
    <Tabs>
      <TabSlot style={{ height: '100%' }} />
      <TabList asChild>
        <CustomTabList>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="image-filter-hdr">Discover</TabButton>
          </TabTrigger>
          <TabTrigger name="community" href="/community" asChild>
            <TabButton icon="account-group-outline">Community</TabButton>
          </TabTrigger>
          <TabTrigger name="flora" href="/flora" asChild>
            <TabButton icon="leaf">Flora</TabButton>
          </TabTrigger>
          <TabTrigger name="bookings" href="/bookings" asChild>
            <TabButton icon="ticket-confirmation-outline">Bookings</TabButton>
          </TabTrigger>
          <TabTrigger name="account" href="/account" asChild>
            <TabButton icon="account-circle-outline">Profile</TabButton>
          </TabTrigger>
        </CustomTabList>
      </TabList>
    </Tabs>
  );
}

export function TabButton({
  children,
  isFocused,
  icon,
  ref,
  ...props
}: TabTriggerSlotProps & { icon: IconName }) {
  const theme = useTheme();
  return (
    <Pressable
      {...props}
      // expo-router 58 still types this ref as the View component; at runtime it's the
      // host instance Pressable expects (React Native 0.88's stricter types).
      ref={ref as Ref<ViewInstance> | undefined}
      accessibilityLabel={typeof children === 'string' ? children : undefined}
      style={({ pressed }) => [styles.tab, pressed && styles.pressed]}>
      <View style={[styles.tabInner, isFocused && { backgroundColor: theme.primary }]}>
        <Icon name={icon} size={18} color={isFocused ? 'onPrimary' : 'textMuted'} />
        {/* Five tabs fit a phone only if the ones not in use show just their icon. */}
        {isFocused ? (
          <ThemedText type="smallStrong" themeColor="onPrimary">
            {children}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

export function CustomTabList(props: TabListProps) {
  const theme = useTheme();
  return (
    <View {...props} style={styles.tabListContainer}>
      <View
        style={[
          styles.innerContainer,
          Shadow.raised,
          { backgroundColor: theme.card, borderColor: theme.border },
        ]}>
        {props.children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tabListContainer: {
    position: 'absolute',
    bottom: 0,
    width: '100%',
    padding: Spacing.three,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  innerContainer: {
    padding: 6,
    borderRadius: Radius.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'space-between',
    maxWidth: MaxContentWidth,
  },
  tab: { flex: 1 },
  tabInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radius.full,
  },
  pressed: { opacity: 0.7 },
});
