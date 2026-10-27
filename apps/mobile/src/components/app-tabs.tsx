import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { Colors } from '@/constants/theme';

export default function AppTabs() {
  return (
    // A solid white bar, as in Stitch. Left transparent, iOS shows content through it
    // whenever it can't tell the screen's scroll view is away from the bottom edge.
    <NativeTabs
      disableTransparentOnScrollEdge
      backgroundColor={Colors.card}
      shadowColor={Colors.border}
      indicatorColor={Colors.primarySoft}
      tintColor={Colors.primary}
      iconColor={{ default: Colors.textMuted, selected: Colors.primary }}
      labelStyle={{ default: { color: Colors.textMuted }, selected: { color: Colors.primary } }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Discover</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="mountain.2" md="landscape" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="community">
        <NativeTabs.Trigger.Label>Community</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.3" md="groups" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="flora">
        <NativeTabs.Trigger.Label>Flora</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="leaf" md="eco" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="bookings">
        <NativeTabs.Trigger.Label>Bookings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="ticket" md="confirmation_number" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Label>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="person.crop.circle" md="account_circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
