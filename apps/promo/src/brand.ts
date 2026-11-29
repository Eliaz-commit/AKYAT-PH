import { colors } from '@akyatph/ui-tokens';
import { loadFont as loadInter } from '@remotion/google-fonts/Inter';
import { loadFont as loadJakarta } from '@remotion/google-fonts/PlusJakartaSans';

const jakarta = loadJakarta('normal', { weights: ['600', '700', '800'], subsets: ['latin'] });
const inter = loadInter('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin'] });

export const font = {
  headline: jakarta.fontFamily,
  body: inter.fontFamily,
};

// The app's palette (apps/mobile/src/constants/theme.ts), plus a few video-only shades.
export const color = {
  ...colors,
  heading: '#012D1D',
  accent: '#AC3400',
  accentBright: '#FD6B36',
  accentSoft: '#FFDBD0',
  background: '#F8F9FF',
  forestDeep: '#0D2A1F',
  white: '#FFFFFF',
};
