/** Shared mobile palette and typography. */

import { colors } from '@akyatph/ui-tokens';
import { Platform, type TextStyle } from 'react-native';

export const Colors = {
  // Text
  text: '#162B23',
  textHeading: '#162B23',
  textSecondary: '#506057',
  textMuted: '#63716A',
  background: '#FFFFFF',
  card: colors.surfaceElevated,
  surfaceLow: '#F3F6F3',
  surface: '#EEF4EE',
  surfaceHigh: '#E6EFE7',
  border: '#DFE6E0',
  borderStrong: '#BBCBC1',
  inputBorder: colors.inputBorder,

  // Forest green: navigation, primary actions, confirmed states
  primary: '#1B503C',
  primaryPressed: colors.primaryActive,
  primarySoft: '#E4F0E6',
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
  screenTitle: {
    fontFamily: Fonts.headlineHeavy,
    fontSize: 34,
    lineHeight: 43,
    letterSpacing: -1.5,
  },
  display: { fontFamily: Fonts.headlineHeavy, fontSize: 30, lineHeight: 38, letterSpacing: -1.2 },
  title: { fontFamily: Fonts.headline, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  headline: { fontFamily: Fonts.headline, fontSize: 21, lineHeight: 28, letterSpacing: -0.8 },
  headlineSm: { fontFamily: Fonts.headline, fontSize: 17, lineHeight: 22, letterSpacing: -0.45 },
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

// Modern iOS supplies its own floating tab bar and safe-area inset.
export const hasNativeBar = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;
export const BottomTabInset = hasNativeBar ? 0 : 86;
export const PageGutter = 22;
export const MaxContentWidth = 800;
