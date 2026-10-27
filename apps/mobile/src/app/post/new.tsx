import { POST_PHOTOS_MAX } from '@akyatph/schemas';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { PopIn, PressableScale, haptic } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { BottomBar, Button, Icon, Notice } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing, Type } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { createPost, type PickedPhoto } from '@/lib/community';
import { errorMessage } from '@/lib/errors';
import { formatDate } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

async function fetchOptions(groupId: string | null) {
  const [trails, trips, group] = await Promise.all([
    supabase
      .from('trails')
      .select('id, name, masl')
      .eq('is_published', true)
      .order('masl', { ascending: false })
      .then(must),
    // RLS returns only this hiker's bookings.
    supabase
      .from('bookings')
      .select('id, expedition:expeditions(start_date, end_date, trail:trails(id, name))')
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(12)
      .then(must),
    groupId
      ? supabase.from('groups').select('id, name').eq('id', groupId).maybeSingle().then(must)
      : null,
  ]);
  return { trails: trails ?? [], trips: trips ?? [], group };
}

export default function NewPostScreen() {
  const theme = useTheme();
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const options = useLoader(userId ? `post:${groupId ?? ''}` : null, () =>
    fetchOptions(groupId ?? null),
  );
  const [body, setBody] = useState('');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [trailId, setTrailId] = useState<string | null>(null);
  const [bookingId, setBookingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!userId) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary">Sign in to share your climbs.</ThemedText>
        <Button label="Sign in" onPress={() => router.navigate('/account')} />
      </View>
    );
  }

  const room = POST_PHOTOS_MAX - photos.length;
  const trip = options.data?.trips.find((t) => t.id === bookingId);

  async function addPhotos(fromCamera: boolean) {
    if (room <= 0) return;
    if (fromCamera) {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Allow the camera', 'Turn on camera access for AkyatPH in Settings.');
        return;
      }
    }
    const picked = fromCamera
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'] })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsMultipleSelection: true,
          selectionLimit: room,
        });
    if (picked.canceled) return;
    haptic.tap();
    setPhotos((p) =>
      [...p, ...picked.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }))].slice(
        0,
        POST_PHOTOS_MAX,
      ),
    );
  }

  async function post() {
    setBusy(true);
    try {
      const id = await createPost(userId!, {
        body,
        photos,
        trailId: trip ? null : trailId,
        bookingId,
        groupId: groupId ?? null,
        summitedOn: trip?.expedition.start_date ?? null,
      });
      haptic.success();
      router.replace({ pathname: '/post/[id]', params: { id } });
    } catch (e) {
      Alert.alert("Couldn't post", errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: options.data?.group ? `Post to ${options.data.group.name}` : 'New summit log',
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <View style={[styles.editor, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <TextInput
              value={body}
              onChangeText={setBody}
              multiline
              maxLength={1000}
              autoFocus
              placeholder="How was the climb? The view, the trail, tips for the next hiker…"
              placeholderTextColor={theme.textMuted}
              accessibilityLabel="Your summit log"
              style={[styles.input, { color: theme.text }]}
            />
            <ThemedText type="small" themeColor="textMuted" style={styles.count}>
              {body.length}/1000
            </ThemedText>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.photoRow}>
            {photos.map((p, i) => (
              <PopIn key={p.uri}>
                <View>
                  <Image source={{ uri: p.uri }} style={styles.thumb} contentFit="cover" />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Remove photo ${i + 1}`}
                    hitSlop={8}
                    onPress={() => setPhotos((list) => list.filter((x) => x.uri !== p.uri))}
                    style={styles.remove}>
                    <Icon name="close" size={14} color="onPrimary" />
                  </Pressable>
                </View>
              </PopIn>
            ))}
            {room > 0 ? (
              <>
                <AddTile
                  icon="image-multiple-outline"
                  label="Photos"
                  onPress={() => addPhotos(false)}
                />
                {Platform.OS !== 'web' ? (
                  <AddTile icon="camera-outline" label="Camera" onPress={() => addPhotos(true)} />
                ) : null}
              </>
            ) : null}
          </ScrollView>
          <ThemedText type="small" themeColor="textMuted">
            Up to {POST_PHOTOS_MAX} photos. We remove location data from them before posting.
          </ThemedText>

          {options.data?.trips.length ? (
            <View style={styles.section}>
              <ThemedText type="headlineSm" themeColor="textHeading">
                Was it an AkyatPH trip?
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                Pick it to mark your post a verified summit.
              </ThemedText>
              <View style={styles.chips}>
                {options.data.trips.map((t) => {
                  const selected = t.id === bookingId;
                  return (
                    <Chip
                      key={t.id}
                      selected={selected}
                      icon={selected ? 'check-decagram' : 'flag-checkered'}
                      label={`${t.expedition.trail.name} · ${formatDate(t.expedition.start_date)}`}
                      onPress={() => setBookingId(selected ? null : t.id)}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}

          {!trip && options.data?.trails.length ? (
            <View style={styles.section}>
              <ThemedText type="headlineSm" themeColor="textHeading">
                Which trail?
              </ThemedText>
              <View style={styles.chips}>
                {options.data.trails.map((t) => {
                  const selected = t.id === trailId;
                  return (
                    <Chip
                      key={t.id}
                      selected={selected}
                      icon="triangle-outline"
                      label={t.name}
                      onPress={() => setTrailId(selected ? null : t.id)}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}

          <Notice icon="leaf" title="Leave No Trace, online too">
            Share the view, not the exact spot of rare plants, and keep other hikers&apos; faces and
            names out unless they&apos;re fine with it.
          </Notice>
        </View>
      </ScrollView>
      <BottomBar>
        <View style={styles.flex}>
          <ThemedText type="smallStrong" themeColor="textHeading">
            {trip ? 'Verified summit' : 'Summit log'}
          </ThemedText>
          <ThemedText type="small" themeColor="textMuted">
            Anyone can see it
          </ThemedText>
        </View>
        <Button
          label="Post"
          variant="accent"
          iconRight="send"
          busy={busy}
          disabled={!body.trim()}
          onPress={post}
        />
      </BottomBar>
    </KeyboardAvoidingView>
  );
}

function AddTile({
  icon,
  label,
  onPress,
}: {
  icon: 'image-multiple-outline' | 'camera-outline';
  label: string;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Add from ${label.toLowerCase()}`}
      onPress={onPress}
      style={[styles.add, { borderColor: theme.borderStrong, backgroundColor: theme.surfaceLow }]}>
      <Icon name={icon} size={24} color="primary" />
      <ThemedText type="smallStrong" themeColor="primary">
        {label}
      </ThemedText>
    </PressableScale>
  );
}

function Chip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: 'check-decagram' | 'flag-checkered' | 'triangle-outline';
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[styles.chip, { backgroundColor: selected ? theme.primary : theme.surfaceLow }]}>
      <Icon name={icon} size={15} color={selected ? 'onPrimary' : 'textSecondary'} />
      <ThemedText
        type="smallStrong"
        themeColor={selected ? 'onPrimary' : 'textSecondary'}
        numberOfLines={1}>
        {label}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  content: { padding: Spacing.three, paddingBottom: 140, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  editor: { borderWidth: 1, borderRadius: Radius.lg, padding: Spacing.three - 4 },
  input: { ...Type.body, fontSize: 16, minHeight: 140, textAlignVertical: 'top' },
  count: { alignSelf: 'flex-end' },
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  photoRow: { paddingHorizontal: Spacing.three, gap: Spacing.two, paddingVertical: 6 },
  thumb: { width: 92, height: 92, borderRadius: Radius.md },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(1, 45, 29, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  add: {
    width: 92,
    height: 92,
    borderRadius: Radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  section: { gap: Spacing.two },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radius.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: '100%',
  },
});
