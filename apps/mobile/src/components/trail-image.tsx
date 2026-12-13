import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import Animated from 'react-native-reanimated';
import { Icon } from '@/components/ui';

// Photos for the seeded trails, from the Stitch designs. A cover an admin uploaded to the
// public trail-photos bucket takes precedence; trails with neither get a canopy gradient.
const PHOTOS: Record<string, number> = {
  'mt-pulag-ambangeg': require('@/assets/images/trails/mt-pulag-ambangeg.jpg'),
  'mt-pulag-akiki': require('@/assets/images/trails/mt-pulag-akiki.jpg'),
  'mt-ulap': require('@/assets/images/trails/mt-ulap.jpg'),
  'mt-ugo-traverse': require('@/assets/images/trails/mt-ugo-traverse.jpg'),
};

const STORAGE = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/storage/v1/object/public/trail-photos/`;

/** The public URL of a cover photo in the trail-photos bucket. */
export function trailPhotoUri(path: string) {
  return STORAGE + path.split('/').map(encodeURIComponent).join('/');
}

export function hasTrailPhoto(trail: { slug: string; photo_path: string | null }) {
  return !!trail.photo_path || Object.hasOwn(PHOTOS, trail.slug);
}

export type PhotoStyle = ComponentProps<typeof Animated.View>['style'];

/** A trail's photo filling its frame, with optional overlays (badges, a scrim) on top. */
export function TrailImage({
  slug,
  photo,
  style,
  imageStyle,
  scrim,
  children,
}: {
  slug: string;
  /** The trail's photo_path, when an admin uploaded a cover. */
  photo?: string | null;
  style?: StyleProp<ViewStyle>;
  imageStyle?: PhotoStyle;
  /** Darken the bottom so white text on the photo stays readable. */
  scrim?: boolean;
  children?: ReactNode;
}) {
  const source = photo ? { uri: trailPhotoUri(photo) } : PHOTOS[slug];
  const image = source ? (
    <Image
      source={source}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      transition={150}
      cachePolicy="memory-disk"
    />
  ) : null;
  return (
    <View style={[styles.frame, style]}>
      {image ? (
        imageStyle ? (
          <Animated.View style={[StyleSheet.absoluteFill, imageStyle]}>{image}</Animated.View>
        ) : (
          image
        )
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
