import { manilaToday, type PlantOrgan } from '@akyatph/schemas';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Button, Icon, IconTile, type IconName } from '@/components/ui';
import { Colors, Radius, Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { errorMessage } from '@/lib/errors';
import {
  CAN_QUEUE_PHOTOS,
  identifyPlant,
  OfflineError,
  preparePhoto,
  queuePhoto,
  setCurrentIdentification,
  trailOn,
} from '@/lib/flora';
import { useSession } from '@/lib/session';

const MODES: { organ: PlantOrgan; label: string }[] = [
  { organ: 'flower', label: 'Flower' },
  { organ: 'leaf', label: 'Leaf' },
  { organ: 'auto', label: 'Whole plant' },
];

const FRAME = 260;
const GLASS = 'rgba(255, 255, 255, 0.9)';
const SMOKE = 'rgba(0, 0, 0, 0.45)';

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [flash, setFlash] = useState(false);
  const [organ, setOrgan] = useState<PlantOrgan>('flower');
  const [busy, setBusy] = useState(false);
  const trail = useLoader(userId, () => trailOn(manilaToday()));

  async function identify(uri: string, width: number, height: number) {
    if (!userId) return;
    setBusy(true);
    try {
      const photo = await preparePhoto(uri, width, height);
      let matches;
      try {
        matches = await identifyPlant(photo.base64, organ);
      } catch (error) {
        if (!(error instanceof OfflineError && CAN_QUEUE_PHOTOS)) throw error;
        await queuePhoto(userId, photo.uri, organ);
        Alert.alert(
          'No signal',
          "We saved the photo. It'll be identified when you're back online.",
        );
        router.back();
        return;
      }
      setCurrentIdentification({
        photoUri: photo.uri,
        organ,
        matches,
        trail: trail.data ?? null,
        spottedOn: manilaToday(),
      });
      router.replace('/plant/result');
    } catch (error) {
      Alert.alert("Couldn't identify", errorMessage(error));
      setBusy(false);
    }
  }

  async function shoot() {
    if (!camera.current || !ready || busy) return;
    let picture;
    try {
      picture = await camera.current.takePictureAsync({ quality: 0.85 });
    } catch {
      Alert.alert("Couldn't take the photo", 'Try again.');
      return;
    }
    await identify(picture.uri, picture.width, picture.height);
  }

  async function pick() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'] });
    if (picked.canceled) return;
    const asset = picked.assets[0];
    await identify(asset.uri, asset.width, asset.height);
  }

  if (!userId) {
    return (
      <Blocked
        icon="account-lock-outline"
        title="Sign in to identify plants"
        body="Your finds are saved to your account.">
        <Button label="Close" variant="outline" onPress={() => router.back()} />
      </Blocked>
    );
  }

  if (!permission) return <View style={styles.black} />;

  if (!permission.granted) {
    return (
      <Blocked
        icon="camera-outline"
        title="Allow the camera"
        body="AkyatPH uses the camera to identify plants you see on the trail. You can also choose a photo you already took.">
        {permission.canAskAgain ? (
          <Button label="Allow camera" onPress={requestPermission} />
        ) : (
          <Button label="Open Settings" onPress={() => Linking.openSettings()} />
        )}
        <Button
          label="Choose from photos"
          variant="outline"
          icon="image-multiple-outline"
          onPress={pick}
        />
        <Button label="Not now" variant="link" onPress={() => router.back()} />
      </Blocked>
    );
  }

  return (
    <View style={styles.black}>
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        flash={flash ? 'on' : 'off'}
        onCameraReady={() => setReady(true)}
      />

      {/* Top bar and the trail you're on */}
      <View style={[styles.top, { paddingTop: insets.top + Spacing.two }]}>
        <View style={styles.topBar}>
          <RoundButton icon="close" label="Close" onPress={() => router.back()} />
          <View style={styles.topTitle}>
            <Icon name="leaf" size={18} color="primary" />
            <ThemedText type="headlineSm" themeColor="textHeading">
              Identify a plant
            </ThemedText>
          </View>
          <RoundButton
            icon={flash ? 'flash' : 'flash-off'}
            label={flash ? 'Turn flash off' : 'Turn flash on'}
            onPress={() => setFlash((f) => !f)}
          />
        </View>
        {trail.data ? (
          <View style={styles.chip}>
            <Icon name="map-marker" size={14} color="primarySoft" />
            <ThemedText type="smallStrong" style={styles.white} numberOfLines={1}>
              {trail.data.name}
            </ThemedText>
          </View>
        ) : null}
      </View>

      {/* Aim here */}
      <View style={styles.middle} pointerEvents="none">
        <Reticle />
        <View style={styles.chip}>
          <Icon name="creation" size={14} color="warmBorder" />
          <ThemedText type="smallStrong" style={styles.white}>
            Fill the frame with one leaf or flower
          </ThemedText>
        </View>
      </View>

      {/* Mode, shutter, and the way out */}
      <LinearGradient
        colors={['rgba(1, 45, 29, 0)', 'rgba(1, 45, 29, 0.9)']}
        style={[styles.bottom, { paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={styles.modes} accessibilityRole="radiogroup">
          {MODES.map((mode) => {
            const selected = mode.organ === organ;
            return (
              <Pressable
                key={mode.organ}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => setOrgan(mode.organ)}
                style={[styles.mode, selected && { backgroundColor: '#FFFFFF' }]}>
                <ThemedText
                  type="smallStrong"
                  numberOfLines={1}
                  style={{ color: selected ? Colors.primary : '#FFFFFF' }}>
                  {mode.label}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.controls}>
          <SideButton icon="image-multiple-outline" label="Gallery" onPress={pick} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Take photo"
            disabled={!ready || busy}
            onPress={shoot}
            style={({ pressed }) => [styles.shutter, pressed && styles.pressed]}>
            <View style={styles.shutterInner}>
              <Icon name="leaf" size={30} color="primary" />
            </View>
          </Pressable>
          <SideButton icon="book-open-variant" label="My finds" onPress={() => router.back()} />
        </View>

        <View style={styles.lnt}>
          <Icon name="hand-back-left-outline" size={14} color="primarySoft" />
          <ThemedText type="small" style={styles.faint}>
            Leave No Trace: photograph, don&apos;t pick.
          </ThemedText>
        </View>
      </LinearGradient>

      {busy ? (
        <View style={styles.veil}>
          <ActivityIndicator size="large" color="#FFFFFF" />
          <ThemedText type="headlineSm" style={styles.white}>
            Identifying…
          </ThemedText>
        </View>
      ) : null}
    </View>
  );
}

/** Four corner marks and a line sweeping down between them. */
function Reticle() {
  const sweep = useSharedValue(0);
  useEffect(() => {
    sweep.set(withRepeat(withTiming(1, { duration: 2200 }), -1, true));
  }, [sweep]);
  const line = useAnimatedStyle(() => ({ transform: [{ translateY: sweep.get() * (FRAME - 4) }] }));

  const corner = (style: ViewStyle) => <View style={[styles.corner, style]} />;
  return (
    <View style={styles.frame}>
      {corner({ top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 18 })}
      {corner({
        top: 0,
        right: 0,
        borderTopWidth: 3,
        borderRightWidth: 3,
        borderTopRightRadius: 18,
      })}
      {corner({
        bottom: 0,
        left: 0,
        borderBottomWidth: 3,
        borderLeftWidth: 3,
        borderBottomLeftRadius: 18,
      })}
      {corner({
        bottom: 0,
        right: 0,
        borderBottomWidth: 3,
        borderRightWidth: 3,
        borderBottomRightRadius: 18,
      })}
      <Animated.View style={[styles.sweep, line]} />
    </View>
  );
}

function RoundButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}>
      <Icon name={icon} size={22} color="textHeading" />
    </Pressable>
  );
}

function SideButton({
  icon,
  label,
  onPress,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.side, pressed && styles.pressed]}>
      <View style={styles.sideIcon}>
        <Icon name={icon} size={24} color="onPrimary" />
      </View>
      <ThemedText type="smallStrong" style={styles.white}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

function Blocked({
  icon,
  title,
  body,
  children,
}: {
  icon: IconName;
  title: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <View style={[styles.blocked, { backgroundColor: Colors.background }]}>
      <IconTile name={icon} size={64} background="primarySoft" color="primary" />
      <ThemedText type="title" themeColor="textHeading" style={styles.centerText}>
        {title}
      </ThemedText>
      <ThemedText themeColor="textSecondary" style={styles.centerText}>
        {body}
      </ThemedText>
      <View style={styles.blockedActions}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  black: { flex: 1, backgroundColor: '#000000' },
  white: { color: '#FFFFFF' },
  faint: { color: 'rgba(255, 255, 255, 0.75)' },
  pressed: { opacity: 0.75 },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
  },
  topBar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: GLASS,
    borderRadius: Radius.full,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  topTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '90%',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: SMOKE,
  },
  middle: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  frame: { width: FRAME, height: FRAME },
  corner: { position: 'absolute', width: 40, height: 40, borderColor: '#FFFFFF' },
  sweep: {
    position: 'absolute',
    left: 12,
    right: 12,
    height: 2,
    borderRadius: 1,
    backgroundColor: Colors.primarySoft,
    boxShadow: '0 0 8px rgba(193, 236, 212, 0.9)',
  },
  bottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: Spacing.six,
    paddingHorizontal: Spacing.three,
    gap: Spacing.four,
    alignItems: 'center',
  },
  modes: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: Radius.full,
    backgroundColor: SMOKE,
  },
  mode: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: Radius.full },
  controls: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.three,
  },
  side: { width: 72, alignItems: 'center', gap: 6 },
  sideIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  shutter: {
    width: 80,
    height: 80,
    borderRadius: 40,
    padding: 5,
    backgroundColor: '#FFFFFF',
  },
  shutterInner: {
    flex: 1,
    borderRadius: 35,
    borderWidth: 3,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lnt: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  veil: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  blocked: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  blockedActions: { gap: Spacing.two, maxWidth: 420, width: '100%' },
  centerText: { textAlign: 'center' },
});
