import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon } from '@/components/ui';

// Photos for the seeded trails, from the Stitch designs. Other trails get a canopy gradient
// until trails have their own photos in the trail-photos bucket.
const PHOTOS: Record<string, number> = {
  'mt-pulag-ambangeg': require('@/assets/images/trails/mt-pulag-ambangeg.jpg'),
  'mt-pulag-akiki': require('@/assets/images/trails/mt-pulag-akiki.jpg'),
  'mt-ulap': require('@/assets/images/trails/mt-ulap.jpg'),
  'mt-ugo-traverse': require('@/assets/images/trails/mt-ugo-traverse.jpg'),
};

/** A trail's photo filling its frame, with optional overlays (badges, a scrim) on top. */
export function TrailImage({
  slug,
  style,
  scrim,
  children,
}: {
  slug: string;
  style?: StyleProp<ViewStyle>;
  /** Darken the bottom so white text on the photo stays readable. */
  scrim?: boolean;
  children?: ReactNode;
}) {
  const photo = PHOTOS[slug];
  return (
    <View style={[styles.frame, style]}>
      {photo ? (
        <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : (
        <LinearGradient
          colors={['#2D6A4F', '#1B4332', '#012D1D']}
          style={[StyleSheet.absoluteFill, styles.placeholder]}>
          <Icon name="image-filter-hdr" size={40} color="primarySoft" />
        </LinearGradient>
      )}
      {scrim ? (
        <LinearGradient
          colors={['rgba(1, 45, 29, 0)', 'rgba(1, 45, 29, 0.15)', 'rgba(1, 20, 12, 0.85)']}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', backgroundColor: '#1B4332' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
});
