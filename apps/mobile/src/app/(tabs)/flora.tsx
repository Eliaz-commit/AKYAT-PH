import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CountUp, PopIn, PressableScale, Skeleton, haptic } from '@/components/motion';
import { scientificStyle } from '@/components/plant-result';
import { ThemedText } from '@/components/themed-text';
import { AppHeader, Badge, Button, Card, Icon, IconTile } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Shadow, Spacing } from '@/constants/theme';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import {
  discardPending,
  floraNotes,
  pendingPhotos,
  photoUrls,
  plantName,
  processPending,
  type FloraNote,
} from '@/lib/flora';
import { formatDate, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

async function fetchFinds() {
  // RLS returns only this hiker's finds.
  const finds =
    must(
      await supabase
        .from('plant_finds')
        .select(
          'id, photo_path, scientific_name, common_name, spotted_on, trail:trails(id, mountain)',
        )
        .order('spotted_on', { ascending: false })
        .order('created_at', { ascending: false }),
    ) ?? [];
  const [urls, notes] = await Promise.all([
    photoUrls(finds.map((f) => f.photo_path)),
    floraNotes(finds.map((f) => f.scientific_name)),
  ]);
  return { finds, urls, notes };
}

type Find = Awaited<ReturnType<typeof fetchFinds>>['finds'][number];

/** Finds on the same trail on the same day are one hike. */
function groupByHike(finds: Find[]) {
  const groups: { key: string; title: string; finds: Find[] }[] = [];
  for (const find of finds) {
    const key = `${find.trail?.id ?? 'none'}|${find.spotted_on}`;
    let group = groups.find((g) => g.key === key);
    if (!group) {
      const day = formatDate(find.spotted_on);
      group = { key, title: find.trail ? `${find.trail.mountain} · ${day}` : day, finds: [] };
      groups.push(group);
    }
    group.finds.push(find);
  }
  return groups;
}

export default function FloraScreen() {
  const theme = useTheme();
  const { session, loading: sessionLoading } = useSession();
  const userId = session?.user.id ?? null;
  const result = useLoader(userId, fetchFinds);
  const [mountain, setMountain] = useState<string | null>(null);
  const [pending, setPending] = useState(() => (userId ? pendingPhotos(userId) : []));

  // Back from the scanner or a find: refresh, and identify photos taken without signal.
  const { reload } = result;
  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      reload();
      setPending(pendingPhotos(userId));
      processPending(userId).then((saved) => {
        setPending(pendingPhotos(userId));
        if (saved > 0) reload();
      });
    }, [userId, reload]),
  );

  if (sessionLoading) return <Centered loading />;
  if (!userId) {
    return (
      <Centered>
        <IconTile name="leaf" size={64} background="primarySoft" color="primary" />
        <ThemedText type="title" themeColor="textHeading">
          Name the plants you see
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          Sign in to photograph flowers and leaves on the trail and keep them in My Finds.
        </ThemedText>
        <Button label="Sign in" onPress={() => router.navigate('/account')} />
      </Centered>
    );
  }

  const finds = result.data?.finds ?? [];
  const notes = result.data?.notes ?? {};
  const urls = result.data?.urls ?? {};
  const mountains = [...new Set(finds.flatMap((f) => (f.trail ? [f.trail.mountain] : [])))];
  const shown = mountain ? finds.filter((f) => f.trail?.mountain === mountain) : finds;
  const waiting = pending.filter((p) => !p.noMatch);
  const unnamed = pending.filter((p) => p.noMatch);

  const species = new Set(finds.map((f) => f.scientific_name));
  const endemic = [...species].filter((s) => notes[s]?.is_ph_endemic).length;
  const hikes = new Set(finds.flatMap((f) => (f.trail ? [`${f.trail.id}|${f.spotted_on}`] : [])))
    .size;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={result.refreshing} onRefresh={result.refresh} />
          }>
          <AppHeader
            screen="Flora"
            right={
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Identify a plant"
                onPress={() => router.push('/scan')}
                style={({ pressed }) => [
                  styles.scanButton,
                  Shadow.raised,
                  { backgroundColor: theme.primary },
                  pressed && styles.pressed,
                ]}>
                <Icon name="camera-outline" size={24} color="onPrimary" />
              </Pressable>
            }
          />

          <View style={styles.header}>
            <ThemedText type="title" themeColor="textHeading">
              My Finds
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Plants you&apos;ve spotted on the trail
            </ThemedText>
          </View>

          {finds.length > 0 ? (
            <View style={styles.stats}>
              <Stat label="Species" value={species.size} />
              <Stat label="PH endemic" value={endemic} accent />
              <Stat label="Hikes" value={hikes} />
            </View>
          ) : null}

          {mountains.length > 0 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.bleed}
              contentContainerStyle={styles.chips}
              accessibilityRole="radiogroup">
              {[null, ...mountains].map((m) => {
                const selected = m === mountain;
                return (
                  <Pressable
                    key={m ?? 'all'}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (selected) return;
                      haptic.select();
                      setMountain(m);
                    }}
                    style={[
                      styles.chip,
                      { backgroundColor: selected ? theme.primary : theme.surfaceLow },
                    ]}>
                    <ThemedText
                      type="smallStrong"
                      themeColor={selected ? 'onPrimary' : 'textSecondary'}>
                      {m ?? 'All'}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          {waiting.length > 0 ? (
            <PendingCard
              icon="cloud-off-outline"
              title={`${plural(waiting.length, 'photo')} waiting for signal`}>
              We&apos;ll identify {waiting.length === 1 ? 'it' : 'them'} once you&apos;re back
              online.
            </PendingCard>
          ) : null}
          {unnamed.map((p) => (
            <PendingCard
              key={p.id}
              icon="leaf-off"
              title="A photo couldn't be identified"
              action={
                <Button
                  label="Remove"
                  size="sm"
                  variant="outline"
                  onPress={() => {
                    discardPending(p.id);
                    setPending(pendingPhotos(userId));
                  }}
                />
              }>
              Pl@ntNet didn&apos;t recognize the plant in a photo you took on{' '}
              {formatDate(p.spottedOn)}.
            </PendingCard>
          ))}

          {result.loading ? (
            <View style={styles.grid}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={styles.cell}>
                  <Skeleton style={styles.skeletonFind} />
                </View>
              ))}
            </View>
          ) : result.error && finds.length === 0 ? (
            <ThemedText themeColor="textSecondary">
              Your finds couldn&apos;t load. Pull down to try again.
            </ThemedText>
          ) : finds.length === 0 ? (
            <Card style={styles.empty}>
              <IconTile name="flower-outline" size={56} background="primarySoft" color="primary" />
              <ThemedText type="headlineSm" themeColor="textHeading">
                No finds yet
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centerText}>
                Photograph a flower or leaf on the trail and we&apos;ll tell you what it is.
              </ThemedText>
              <Button
                label="Identify a plant"
                icon="camera-outline"
                onPress={() => router.push('/scan')}
              />
            </Card>
          ) : (
            groupByHike(shown).map((group) => (
              <View key={group.key} style={styles.group}>
                <View style={styles.groupHead}>
                  <ThemedText type="label" themeColor="textMuted">
                    {group.title.toUpperCase()}
                  </ThemedText>
                  <ThemedText type="smallStrong" themeColor="textMuted">
                    {plural(group.finds.length, 'plant')}
                  </ThemedText>
                </View>
                <View style={styles.grid}>
                  {group.finds.map((find, i) => (
                    <FindCard
                      key={find.id}
                      index={i}
                      find={find}
                      photo={urls[find.photo_path]}
                      note={notes[find.scientific_name]}
                    />
                  ))}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

/** A saved find. Finds pop into the grid as they first show, a new one included. */
function FindCard({
  index,
  find,
  photo,
  note,
}: {
  index: number;
  find: Find;
  photo?: string;
  note?: FloraNote;
}) {
  const theme = useTheme();
  const name = plantName(
    { scientificName: find.scientific_name, commonName: find.common_name },
    note,
  );
  return (
    <PopIn delay={Math.min(index, 6) * 45} style={styles.cell}>
      <PressableScale
        accessibilityRole="link"
        accessibilityLabel={name}
        onPress={() => router.push({ pathname: '/find/[id]', params: { id: find.id } })}>
        <View
          style={[
            styles.findCard,
            Shadow.card,
            { backgroundColor: theme.card, borderColor: theme.border },
          ]}>
          <Image
            source={photo ? { uri: photo, cacheKey: find.photo_path } : null}
            style={[styles.findPhoto, { backgroundColor: theme.surfaceLow }]}
            contentFit="cover"
            transition={150}
          />
          <View style={styles.findBody}>
            <ThemedText type="headlineSm" themeColor="textHeading" numberOfLines={1}>
              {name}
            </ThemedText>
            <ThemedText type="small" themeColor="success" style={scientificStyle} numberOfLines={1}>
              {find.scientific_name}
            </ThemedText>
            {note?.is_ph_endemic ? <Badge label="PH endemic" tone="warning" /> : null}
          </View>
        </View>
      </PressableScale>
    </PopIn>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: boolean }) {
  return (
    <Card style={styles.stat}>
      <ThemedText type="label" themeColor="textMuted">
        {label.toUpperCase()}
      </ThemedText>
      <CountUp
        value={value}
        duration={700}
        type="metric"
        themeColor={accent ? 'warmText' : 'textHeading'}
      />
    </Card>
  );
}

function PendingCard({
  icon,
  title,
  children,
  action,
}: {
  icon: 'cloud-off-outline' | 'leaf-off';
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.pending}>
      <View style={[styles.pendingAccent, { backgroundColor: theme.warm }]} />
      <IconTile name={icon} size={40} background="warmBackground" color="warmText" />
      <View style={styles.pendingBody}>
        <ThemedText type="bodyStrong" themeColor="textHeading">
          {title}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {children}
        </ThemedText>
      </View>
      {action}
    </Card>
  );
}

function Centered({ children, loading }: { children?: ReactNode; loading?: boolean }) {
  const theme = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: theme.background }]}>
      {loading ? <ActivityIndicator /> : children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, flexDirection: 'row', justifyContent: 'center' },
  safeArea: { flex: 1, maxWidth: MaxContentWidth },
  content: {
    paddingHorizontal: Spacing.three,
    gap: Spacing.three,
    paddingBottom: BottomTabInset + Spacing.four,
  },
  header: { gap: Spacing.one, marginTop: Spacing.two },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
    gap: Spacing.three,
  },
  centerText: { textAlign: 'center' },
  pressed: { opacity: 0.85 },
  scanButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { flexDirection: 'row', gap: Spacing.two },
  stat: { flex: 1, gap: 2, paddingVertical: 12 },
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  chips: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  chip: { borderRadius: Radius.full, paddingHorizontal: 16, paddingVertical: 9 },
  pending: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three - 4,
    overflow: 'hidden',
    paddingLeft: Spacing.three + 4,
  },
  pendingAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 },
  pendingBody: { flex: 1, gap: 2 },
  loading: { marginTop: Spacing.five },
  skeletonFind: { height: 210 },
  empty: { alignItems: 'center', gap: Spacing.three - 4, paddingVertical: Spacing.four },
  group: { gap: Spacing.two + 4 },
  groupHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three - 4 },
  cell: { width: '48%', flexGrow: 1, maxWidth: '50%' },
  findCard: { borderRadius: Radius.lg, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  findPhoto: { width: '100%', aspectRatio: 1 },
  findBody: { padding: Spacing.three - 4, gap: 2 },
});
