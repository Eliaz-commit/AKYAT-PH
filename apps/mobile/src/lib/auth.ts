import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { UserFacingError } from './errors';
import { supabase } from './supabase';

/**
 * Shown once the Google provider is switched on in Supabase and the app's return address is
 * allowed (README, Google sign-in).
 */
export const GOOGLE_ENABLED = process.env.EXPO_PUBLIC_AUTH_GOOGLE === 'true';

/**
 * Where Google sign-in comes back to. Phones always use the app's own scheme, even in Expo Go:
 * Supabase refuses return addresses with an IP address (Expo Go's exp://192.168.…), and the
 * sign-in sheet catches akyatph:// itself, so the app doesn't need to own the scheme. On Android
 * that catch only works in a real build, where the app does own it. The web uses its own page.
 */
export function authCallbackUrl() {
  return Platform.OS === 'web' ? Linking.createURL('auth/callback') : 'akyatph://auth/callback';
}

/**
 * Signs in with Google in the system's sign-in sheet. Resolves true once signed in, false if
 * the hiker closed the sheet. The session lands through onAuthStateChange like any sign-in.
 */
export async function signInWithGoogle(): Promise<boolean> {
  const redirectTo = authCallbackUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) throw new UserFacingError("Google sign-in didn't start. Try again.");

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return false;
  await finishSignIn(result.url);
  return true;
}

/** Turns the return address into a session: tokens in the fragment, or a one-time code. */
async function finishSignIn(url: string) {
  const fail = () =>
    new UserFacingError("Google sign-in didn't finish. Try again, or use your email.");
  const [beforeHash, hash = ''] = url.split('#');
  const query = new URLSearchParams(beforeHash.split('?')[1] ?? '');
  const fragment = new URLSearchParams(hash);
  if (query.get('error') || fragment.get('error')) throw fail();

  const code = query.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw fail();
    return;
  }
  const access_token = fragment.get('access_token');
  const refresh_token = fragment.get('refresh_token');
  if (!access_token || !refresh_token) throw fail();
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) throw fail();
}
