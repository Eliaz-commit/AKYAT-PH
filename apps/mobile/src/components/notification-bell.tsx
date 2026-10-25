import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Icon } from '@/components/ui';
import { useTheme } from '@/hooks/use-theme';
import { useUnreadNotifications } from '@/lib/notifications';
import { useSession } from '@/lib/session';

/** The bell for tab headers, with a live unread count. Hidden when signed out. */
export function NotificationBell() {
  const theme = useTheme();
  const { session } = useSession();
  const { unread } = useUnreadNotifications();
  if (!session) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      hitSlop={6}
      onPress={() => router.push('/notifications')}
      style={({ pressed }) => [
        styles.bell,
        { backgroundColor: theme.surfaceLow },
        pressed && styles.pressed,
      ]}>
      <Icon name={unread ? 'bell-badge-outline' : 'bell-outline'} size={22} color="textHeading" />
      {unread > 0 ? (
        <View
          style={[styles.count, { backgroundColor: theme.accent, borderColor: theme.background }]}>
          <ThemedText type="label" themeColor="onPrimary" style={styles.countText}>
            {unread > 99 ? '99+' : unread}
          </ThemedText>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  count: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { fontSize: 10, lineHeight: 12, letterSpacing: 0 },
});
