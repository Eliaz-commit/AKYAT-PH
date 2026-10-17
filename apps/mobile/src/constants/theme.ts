/**
 * App colors and type, matching the Cordillera Canopy design system in Stitch
 * (project 7024264219031896182). The designs are light only, so the app is too.
 */

import { colors } from '@akyatph/ui-tokens';
import { Platform, type TextStyle } from 'react-native';

export const Colors = {
  // Text
  text: colors.textStrong,
  textHeading: '#012D1D',
  textSecondary: '#414844',
  textMuted: '#717973',

  // Surfaces, from lowest to highest
  background: '#F8F9FF',
  card: colors.surfaceElevated,
  surfaceLow: '#EFF4FF',
  surface: '#E6EEFF',
  surfaceHigh: '#DEE9FC',
  border: colors.border,
  borderStrong: '#C1C8C2',
  inputBorder: colors.inputBorder,

  // Forest green: navigation, primary actions, confirmed states
  primary: colors.primary,
  primaryPressed: colors.primaryActive,
  primarySoft: colors.primarySoft,
  onPrimary: '#FFFFFF',
  onPrimarySoft: '#274E3D',
  success: colors.success,

  // Terracotta: prices, urgency, booking calls to action
  accent: '#AC3400',
  accentBright: '#FD6B36',
  accentSoft: '#FFDBD0',
  accentTint: '#FFF8F5',
  onAccentSoft: '#832600',

  // Amber: warnings and in-progress states
  warm: colors.amber,
  warmText: colors.amberText,
  warmBackground: colors.amberSoft,
  warmBorder: colors.amberBorder,

  danger: '#BA1A1A',
  dangerBackground: '#FFDAD6',
  onDangerBackground: '#93000A',
} as const;

export type ThemeColor = keyof typeof Colors;

/** Font families, loaded in the root layout. Pick the family by weight: custom fonts ignore fontWeight. */
export const Fonts = {
  headline: 'PlusJakartaSans_700Bold',
  headlineSemi: 'PlusJakartaSans_600SemiBold',
  headlineHeavy: 'PlusJakartaSans_800ExtraBold',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemi: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
} as const;

/** Type scale from the design system (mobile sizes). */
export const Type = {
  display: { fontFamily: Fonts.headlineHeavy, fontSize: 28, lineHeight: 34, letterSpacing: -0.5 },
  title: { fontFamily: Fonts.headline, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  headline: { fontFamily: Fonts.headline, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  headlineSm: { fontFamily: Fonts.headline, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 },
  body: { fontFamily: Fonts.body, fontSize: 15, lineHeight: 22 },
  bodyStrong: { fontFamily: Fonts.bodySemi, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: Fonts.body, fontSize: 13, lineHeight: 18 },
  smallStrong: { fontFamily: Fonts.bodySemi, fontSize: 13, lineHeight: 18 },
  label: { fontFamily: Fonts.bodyBold, fontSize: 11, lineHeight: 14, letterSpacing: 0.6 },
  price: { fontFamily: Fonts.headlineHeavy, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  metric: { fontFamily: Fonts.headlineHeavy, fontSize: 30, lineHeight: 36, letterSpacing: -0.6 },
  code: { fontFamily: Fonts.mono, fontSize: 12, lineHeight: 16 },
} as const satisfies Record<string, TextStyle>;

export type TypeName = keyof typeof Type;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const Radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 } as const;

/** Level 2 elevation: a soft forest-tinted shadow for cards that sit above the canvas. */
export const Shadow = {
  card: {
    boxShadow: '0 1px 2px rgba(27, 67, 50, 0.06), 0 4px 14px -4px rgba(27, 67, 50, 0.08)',
  },
  raised: {
    boxShadow: '0 8px 24px -4px rgba(27, 67, 50, 0.12), 0 2px 6px -1px rgba(27, 67, 50, 0.06)',
  },
} as const;

/**
 * Extra space under a tab screen's content. On iOS the bottom safe area already covers
 * the native tab bar (tab screens use SafeAreaView with the bottom edge). Android's bar
 * and the web's floating bar sit over the content, so leave room for them.
 */
export const BottomTabInset = Platform.select({ ios: 0, android: 80, default: 88 });
export const MaxContentWidth = 800;
