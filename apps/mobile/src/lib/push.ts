// Push notifications to this phone. Every in-app notification is also pushed to the
// phones its recipient registered (the send-push-notifications Edge Function). Pushes need
// the app's Expo project ID (app.json → extra.eas.projectId, set by `eas init`); in Expo Go
// they work on iPhone, and on Android only in a build of the app.

import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { UserFacingError } from './errors';
import { appRouteFor } from './notifications';
import { supabase } from './supabase';

const TOKEN_KEY = 'akyatph.pushToken';

export const PUSH_SUPPORTED = Platform.OS === 'ios' || Platform.OS === 'android';

// A push that arrives while the app is open still shows as a banner; the bell also updates.
if (PUSH_SUPPORTED) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

function projectId(): string | undefined {
  const fromConfig = Constants.expoConfig?.extra?.eas?.projectId;
  return typeof fromConfig === 'string' ? fromConfig : Constants.easConfig?.projectId;
}

function storedToken(): string | null {
  try {
    return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null;
  } catch {
    return null;
  }
}

function storeToken(token: string | null) {
  try {
    if (token) globalThis.localStorage?.setItem(TOKEN_KEY, token);
    else globalThis.localStorage?.removeItem(TOKEN_KEY);
  } catch {
    // Nothing to do: the next launch registers again.
  }
}

/** This phone's Expo push token. Asks for permission only when `ask`; null if not allowed. */
async function pushToken(ask: boolean): Promise<string | null> {
  if (!PUSH_SUPPORTED || !Device.isDevice) return null;
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return null;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Trip updates',
      importance: AndroidImportance.DEFAULT,
    });
  }
  const id = projectId();
  if (!id) {
    throw new UserFacingError(
      "Phone notifications aren't set up in this version of the app yet. You still get them here and by email.",
    );
  }
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    return data;
  } catch {
    throw new UserFacingError(
      Platform.OS === 'android'
        ? 'On Android, phone notifications need the AkyatPH app rather than Expo Go.'
        : "Your phone didn't give us a notification address. Try again in a moment.",
    );
  }
}

async function register(token: string) {
  const { error } = await supabase.rpc('register_push_token', {
    p_token: token,
    p_platform: Platform.OS,
  });
  if (error) throw new UserFacingError("That didn't save. Try again.");
  storeToken(token);
}

/** Turns on pushes to this phone for the signed-in hiker. False if they declined. */
export async function enablePush(): Promise<boolean> {
  const token = await pushToken(true);
  if (!token) return false;
  await register(token);
  return true;
}

/** Stops pushes to this phone. Call before signing out. */
export async function disablePush() {
  const token = storedToken();
  if (!token) return;
  await supabase.rpc('unregister_push_token', { p_token: token });
  storeToken(null);
}

/** Whether this phone gets pushes: allowed, and registered from this app. */
export async function pushEnabled(): Promise<boolean> {
  if (!PUSH_SUPPORTED || !storedToken()) return false;
  const permission = await Notifications.getPermissionsAsync();
  return permission.granted;
}

let openedLaunchPush = false;

/**
 * Keeps this phone registered while someone is signed in (tokens can change), and opens
 * the screen a tapped push points to, including the one that launched the app.
 */
export function usePushNotifications(userId: string | null) {
  useEffect(() => {
    if (!userId || !PUSH_SUPPORTED || !storedToken()) return;
    pushToken(false)
      .then((token) => (token ? register(token) : undefined))
      .catch(() => {});
  }, [userId]);

  useEffect(() => {
    if (!PUSH_SUPPORTED) return;
    const open = (response: Notifications.NotificationResponse) => {
      const link = response.notification.request.content.data?.link;
      const route = appRouteFor(typeof link === 'string' ? link : null);
      router.push(route ?? '/notifications');
    };
    const launch = Notifications.getLastNotificationResponse();
    if (launch && !openedLaunchPush) {
      openedLaunchPush = true;
      open(launch);
    }
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
}
