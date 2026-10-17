/**
 * App colors, built from the shared Cordillera Canopy tokens in @akyatph/ui-tokens.
 * Light is the designed theme; dark keeps the same roles on dark surfaces.
 */

import '@/global.css';

import { colors } from '@akyatph/ui-tokens';
import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: colors.textStrong,
    textSecondary: colors.textMuted,
    background: colors.surfaceBase,
    backgroundElement: colors.surfaceElevated,
    backgroundSelected: colors.surfaceSunken,
    border: colors.border,
    primary: colors.primary,
    onPrimary: '#FFFFFF',
    danger: colors.danger,
    warmBackground: colors.amberSoft,
    warmText: colors.amberText,
  },
  dark: {
    text: '#F1F5F9',
    textSecondary: '#94A3B8',
    background: '#0B1410',
    backgroundElement: '#15211B',
    backgroundSelected: '#1F2E27',
    border: '#24352C',
    primary: '#52B788',
    onPrimary: '#0B1410',
    danger: '#F87171',
    warmBackground: '#3A2A0C',
    warmText: '#FBBF24',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: 'system-ui',
    serif: 'ui-serif',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 800;
