import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { EnterItem, PressableScale, haptic } from '@/components/motion';
import { PostCard } from '@/components/post-card';
import { BadgeShelf, ClimbStats, PublicProfileCard } from '@/components/profile-parts';
import { ThemedText } from '@/components/themed-text';
import { TrailImage } from '@/components/trail-image';
import { Button, Card, Icon, Notice, SectionTitle } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useFeed } from '@/hooks/use-feed';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { badgeProgress, climbTotals } from '@/lib/badges';
import { fetchPublicProfile, setBlocked, setFollowing } from '@/lib/community';
import { errorMessage } from '@/lib/errors';
import { daysBetween, formatDate, monthYear } from '@/lib/format';
import { useSession } from '@/lib/session';

export default function HikerScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const loader = useLoader(id ? `${id}:${userId ?? ''}` : null, () => fetchPublicProfile(id));
  const feed = useFeed(id ? { authorId: id } : null, userId);
  // The Follow button's position while a change saves.
  const [follow, setFollow] = useState<{ on: boolean; count: number } | null>(null);
  const [busy, setBusy] = useState(false);

  if (loader.loading || loader.error || !loader.data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loader.loading ? (
          <ActivityIndicator />
        ) : (
          <ThemedText themeColor="textSecondary">
            {loader.error ? "This profile couldn't load." : 'This hiker is no longer on AkyatPH.'}
          </ThemedText>
        )}
      </View>
    );
  }

  const p = loader.data;
  const following = follow?.on ?? p.is_following;
  const followers = follow?.count ?? p.followers;
  const climbs = p.climbs;
  const badges = climbs
    ? badgeProgress(
        climbs.map((c) => ({
          slug: c.slug,
          mountain: c.mountain,
          region: c.region,
          masl: c.masl,
          difficulty: c.difficulty,
          days: daysBetween(c.start_date, c.end_date) + 1,
        })),
      )
    : [];
  const totals = climbs ? climbTotals(climbs.map((c) => c.elevation_profile)) : null;

  async function toggleFollow() {
    if (!userId) {
      router.navigate('/account');
      return;
    }
    const next = !following;
    setFollow({ on: next, count: followers + (next ? 1 : -1) });
    if (next) haptic.success();
    setBusy(true);
    try {
      await setFollowing(p.id, next);
    } catch (e) {
      setFollow(null);
      Alert.alert("Couldn't save", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function more() {
    if (!userId || p.is_me) return;
    Alert.alert(p.name, undefined, [
      p.is_blocked
        ? {
            text: `Unblock ${p.name}`,
            onPress: () =>
              setBlocked(p.id, false).then(loader.reload, (e) =>
                Alert.alert("Couldn't unblock", errorMessage(e)),
              ),
          }
        : {
            text: `Block ${p.name}`,
            style: 'destructive',
            onPress: () =>
              Alert.alert(
                `Block ${p.name}?`,
                "They won't be able to follow you or comment on your posts, and you won't see theirs.",
                [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Block',
                    style: 'destructive',
                    onPress: () =>
                      setBlocked(p.id, true).then(
                        () => {
                          setFollow(null);
                          loader.reload();
                          feed.reload();
                        },
                        (e) => Alert.alert("Couldn't block", errorMessage(e)),
                      ),
                  },
                ],
              ),
          },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: p.name,
          headerRight:
            userId && !p.is_me
              ? () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="More options"
                    hitSlop={10}
                    onPress={more}>
                    <Icon name="dots-horizontal" size={24} color="primary" />
                  </Pressable>
                )
              : undefined,
        }}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={loader.refreshing}
            onRefresh={() => {
              setFollow(null);
              loader.refresh();
              feed.refresh();
            }}
          />
        }>
        <View style={styles.inner}>
          <PublicProfileCard
            name={p.name}
            bio={p.bio}
            since={monthYear(p.since)}
            followers={followers}
            following={p.following}
            verified={!!climbs?.length}>
            {p.is_me ? (
              <Button
                label="Edit your profile"
                icon="pencil-outline"
                variant="outline"
                onPress={() => router.navigate('/account')}
              />
            ) : p.is_blocked ? (
              <Notice icon="account-cancel-outline" tone="warning" title="You blocked this hiker">
                Unblock them from the menu at the top to see their posts again.
              </Notice>
            ) : (
              <Button
                label={following ? 'Following' : 'Follow'}
                icon={following ? 'account-check-outline' : 'account-plus-outline'}
                variant={following ? 'outline' : 'primary'}
                disabled={busy}
                onPress={toggleFollow}
              />
            )}
          </PublicProfileCard>

          {climbs && totals ? (
            <>
              <ClimbStats
                summits={new Set(climbs.map((c) => c.slug)).size}
                distance={totals.distance}
                gain={totals.gain}
              />
              <BadgeShelf badges={badges} />
              {climbs.length ? (
                <>
                  <SectionTitle icon="flag-checkered">Summits</SectionTitle>
                  {climbs.slice(0, 10).map((c, i) => (
                    <EnterItem key={`${c.slug}-${c.start_date}`} index={i}>
                      <PressableScale
                        accessibilityRole="link"
                        onPress={() =>
                          router.push({ pathname: '/trail/[slug]', params: { slug: c.slug } })
                        }>
                        <Card style={styles.climb}>
                          <TrailImage slug={c.slug} photo={c.photo_path} style={styles.thumb} />
                          <View style={styles.flex}>
                            <ThemedText
                              type="headlineSm"
                              themeColor="textHeading"
                              numberOfLines={1}>
                              {c.name}
                            </ThemedText>
                            <ThemedText type="small" themeColor="textSecondary">
                              {formatDate(c.start_date)} · {c.masl.toLocaleString('en-PH')} MASL
                            </ThemedText>
                          </View>
                          <Icon name="check-decagram" size={20} color="success" />
                        </Card>
                      </PressableScale>
                    </EnterItem>
                  ))}
                </>
              ) : null}
            </>
          ) : (
            <View style={[styles.private, { backgroundColor: theme.surfaceLow }]}>
              <Icon name="lock-outline" size={18} color="textSecondary" />
              <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                {p.name} keeps their climbs and badges private.
              </ThemedText>
            </View>
          )}

          {!p.is_blocked ? (
            <>
              <SectionTitle icon="image-multiple-outline">Summit logs</SectionTitle>
              {feed.loading ? (
                <ActivityIndicator />
              ) : feed.posts.length ? (
                <>
                  {feed.posts.map((post, i) => (
                    <EnterItem key={post.id} index={i} animate={i < 6}>
                      <PostCard
                        post={post}
                        liked={feed.liked.has(post.id)}
                        userId={userId}
                        onChanged={feed.reload}
                      />
                    </EnterItem>
                  ))}
                  {feed.hasMore ? (
                    <Button
                      label="Show more"
                      variant="outline"
                      busy={feed.loadingMore}
                      onPress={feed.more}
                    />
                  ) : null}
                </>
              ) : (
                <ThemedText themeColor="textSecondary">No summit logs yet.</ThemedText>
              )}
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { padding: Spacing.three, paddingBottom: Spacing.six, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  climb: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  thumb: { width: 56, height: 56, borderRadius: Radius.md },
  private: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'center',
    borderRadius: Radius.md,
    padding: Spacing.three - 4,
  },
});
