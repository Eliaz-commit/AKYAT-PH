import AppTabs from '@/components/app-tabs';
import { usePushNotifications } from '@/lib/push';
import { useSession } from '@/lib/session';

export default function TabsLayout() {
  const { session } = useSession();
  // Here rather than the root layout, so a tapped push can open a screen right away.
  usePushNotifications(session?.user.id ?? null);
  return <AppTabs />;
}
