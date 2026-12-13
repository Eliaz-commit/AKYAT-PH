import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useReducedMotion } from 'react-native-reanimated';
import { useEffect } from 'react';

import { Colors, Fonts } from '@/constants/theme';
import { NotificationsProvider } from '@/lib/notifications';
import { SavedTrailsProvider } from '@/lib/saved';
import { SessionProvider } from '@/lib/session';

SplashScreen.preventAutoHideAsync();

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: Colors.primary,
    background: Colors.background,
    card: Colors.background,
    text: Colors.textHeading,
    border: Colors.border,
  },
};

export default function RootLayout() {
  const reduce = useReducedMotion();
  const [loaded, error] = useFonts({
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    ...MaterialCommunityIcons.font,
  });
  // If a font fails to load, carry on with the system font rather than a blank screen.
  const ready = loaded || error !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;

  return (
    <SessionProvider>
      <NotificationsProvider>
        <SavedTrailsProvider>
          <ThemeProvider value={navigationTheme}>
            <StatusBar style="dark" />
            <Stack
              screenOptions={{
                headerTransparent: false,
                headerBackButtonDisplayMode: 'minimal',
                headerTintColor: Colors.primary,
                headerShadowVisible: false,
                headerTitleStyle: {
                  fontFamily: Fonts.headline,
                  fontSize: 17,
                  color: Colors.textHeading,
                },
                contentStyle: { backgroundColor: Colors.background },
              }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="trail/[slug]" options={{ title: '' }} />
              <Stack.Screen name="book/[expeditionId]" options={{ title: 'Checkout' }} />
              <Stack.Screen name="booking/[id]" options={{ title: 'My booking' }} />
              <Stack.Screen
                name="scan"
                options={{ headerShown: false, presentation: 'fullScreenModal', animation: 'fade' }}
              />
              <Stack.Screen name="plant/result" options={{ title: '' }} />
              <Stack.Screen name="find/[id]" options={{ title: '' }} />
              <Stack.Screen name="notifications" options={{ title: 'Notifications' }} />
              <Stack.Screen name="post/new" options={{ title: 'New summit log' }} />
              <Stack.Screen name="post/[id]" options={{ title: 'Summit log' }} />
              <Stack.Screen name="hiker/[id]" options={{ title: '' }} />
              <Stack.Screen name="group/[id]" options={{ title: '' }} />
              <Stack.Screen name="group/edit" options={{ title: 'Hiking club' }} />
              <Stack.Screen name="guide-trips" options={{ title: 'Guide trips' }} />
              <Stack.Screen name="guide/[id]" options={{ title: '' }} />
              <Stack.Screen
                name="settings/index"
                options={{ title: 'Settings', animation: reduce ? 'none' : 'slide_from_right' }}
              />
              <Stack.Screen
                name="settings/[section]"
                options={{ title: 'Settings', animation: reduce ? 'none' : 'slide_from_right' }}
              />
              <Stack.Screen name="delete-account" options={{ title: 'Delete account' }} />
              <Stack.Screen name="reset-password" options={{ title: 'Reset password' }} />
              <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
            </Stack>
          </ThemeProvider>
        </SavedTrailsProvider>
      </NotificationsProvider>
    </SessionProvider>
  );
}
