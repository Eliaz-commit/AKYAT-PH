import { NativeTabs } from 'expo-router/native-tabs';

import { Colors, hasNativeBar } from '@/constants/theme';
import FloatingTabs from './floating-tabs';

export default function AppTabs() {
  if (!hasNativeBar) return <FloatingTabs />;
  return (
    // Let iOS draw its floating bar with the system symbols.
    <NativeTabs
      disableTransparentOnScrollEdge
      backgroundColor={Colors.card}
      shadowColor={Colors.border}
      indicatorColor={Colors.primarySoft}
      tintColor={Colors.primary}
      iconColor={{ default: '#14151A', selected: Colors.primary }}
      labelStyle={{ default: { color: '#14151A' }, selected: { color: Colors.primary } }}>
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
