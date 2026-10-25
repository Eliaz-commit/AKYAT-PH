import { Redirect } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';

// Google sign-in returns here. On phones the sign-in sheet catches the address before the
// app opens it, so this only shows if Android also opens the link: it goes on to Profile.
// On the web it hands the address back to the window that started the sign-in.
WebBrowser.maybeCompleteAuthSession();

export default function AuthCallback() {
  return <Redirect href="/account" />;
}
