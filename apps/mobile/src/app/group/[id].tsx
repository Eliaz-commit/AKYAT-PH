import { manilaToday } from '@akyatph/schemas';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { GroupMark } from '@/components/group-card';
import { EnterItem, FadeInView, PressableScale, haptic } from '@/components/motion';
import { PostCard } from '@/components/post-card';
import { ThemedText } from '@/components/themed-text';
import { TrailImage } from '@/components/trail-image';
import { Avatar, Badge, Button, Card, Icon, SectionTitle } from '@/components/ui';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useFeed } from '@/hooks/use-feed';
import { must, useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { fetchGroup, groups, type GroupDetail } from '@/lib/community';
import { errorMessage } from '@/lib/errors';
import { dateRange, peso, plural } from '@/lib/format';
import { useSession } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** Upcoming published departures a manager can pin. */
async function fetchPinnable() {
  return must(
    await supabase
      .from('expeditions')
      .select('id, title, start_date, end_date, trail:trails(name)')
      .eq('status', 'published')
      .gt('start_date', manilaToday())
      .order('start_date')
      .limit(30),
  );
}

export default function GroupScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const loader = useLoader(id ? `${id}:${userId ?? ''}` : null, () => fetchGroup(id));
  const feed = useFeed(id ? { groupId: id } : null, userId);
  const [busy, setBusy] = useState(false);
  const [picking, setPicking] = useState(false);
  const pinnable = useLoader(picking ? 'pinnable' : null, fetchPinnable);

  // Back from editing or posting: show what changed.
  const { reload } = loader;
  const { reload: reloadFeed } = feed;
  useFocusEffect(
    useCallback(() => {
      reload();
      reloadFeed();
    }, [reload, reloadFeed]),
  );

  if (loader.loading || loader.error || !loader.data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loader.loading ? (
          <ActivityIndicator />
        ) : (
          <ThemedText themeColor="textSecondary">
            {loader.error ? "This group couldn't load." : 'This group is gone.'}
          </ThemedText>
        )}
      </View>
    );
  }

  const g = loader.data;
  const member = g.my_status === 'active';
  const manager = member && (g.my_role === 'owner' || g.my_role === 'admin');

  async function act(run: () => Promise<unknown>, success?: () => void) {
    setBusy(true);
    try {
      await run();
      success?.();
      loader.reload();
    } catch (e) {
      Alert.alert("That didn't work", errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const join = () =>
    userId
      ? act(
          () => groups.join(g.id),
          () => haptic.success(),
        )
      : router.navigate('/account');

  const leave = () =>
    Alert.alert(
      g.my_status === 'pending' ? 'Cancel your request?' : `Leave ${g.name}?`,
      undefined,
      [
        { text: 'Stay', style: 'cancel' },
        {
          text: g.my_status === 'pending' ? 'Cancel request' : 'Leave',
          style: 'destructive',
          onPress: () => act(() => groups.leave(g.id)),
        },
      ],
    );

  function menu() {
    Alert.alert(g.name, undefined, [
      ...(manager
        ? [
            {
              text: 'Edit group',
              onPress: () => router.push({ pathname: '/group/edit', params: { id: g.id } }),
            },
          ]
        : []),
      ...(member ? [{ text: 'Leave group', style: 'destructive' as const, onPress: leave }] : []),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  return (
    <View style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen
        options={{
          title: g.name,
          headerRight: member
            ? () => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Group options"
                  hitSlop={10}
                  onPress={menu}>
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
              loader.refresh();
              feed.refresh();
            }}
          />
        }>
        <View style={styles.inner}>
          <Card style={styles.header}>
            <LinearGradient
              colors={['#2D6A4F', '#1B4332', '#012D1D']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.banner}>
              <View style={styles.bannerTop}>
                {g.is_verified ? (
                  <Badge label="Verified club" tone="success" icon="check-decagram" />
                ) : null}
                {g.hidden ? <Badge label="Hidden by AkyatPH" tone="danger" /> : null}
              </View>
            </LinearGradient>
            <View style={styles.headerBody}>
              <View style={styles.markRing}>
                <GroupMark name={g.name} size={72} />
              </View>
              <ThemedText type="title" themeColor="textHeading">
                {g.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {[g.home_region, plural(g.member_count, 'member')].filter(Boolean).join(' · ')}
                {' · '}
                {g.join_policy === 'open' ? 'Open to all' : 'Join by request'}
              </ThemedText>
              {g.about ? <ThemedText themeColor="textSecondary">{g.about}</ThemedText> : null}
              <FadeInView key={`${g.my_status}-${g.my_role}`}>
                {member ? (
                  <Button
                    label="Post to the group"
                    icon="camera-plus-outline"
                    variant="accent"
                    onPress={() =>
                      router.push({ pathname: '/post/new', params: { groupId: g.id } })
                    }
                  />
                ) : g.my_status === 'pending' ? (
                  <Button
                    label="Requested · Cancel"
                    icon="timer-sand"
                    variant="outline"
                    busy={busy}
                    onPress={leave}
                  />
                ) : (
                  <Button
                    label={
                      !userId
                        ? 'Sign in to join'
                        : g.join_policy === 'open'
                          ? 'Join group'
                          : 'Ask to join'
                    }
                    icon="account-plus-outline"
                    busy={busy}
                    onPress={join}
                  />
                )}
              </FadeInView>
            </View>
          </Card>

          {manager && g.requests.length ? (
            <Requests
              group={g}
              busy={busy}
              onReview={(user, ok) =>
                act(() => groups.review(g.id, user, ok), ok ? haptic.success : undefined)
              }
            />
          ) : null}

          <SectionTitle
            icon="calendar-star"
            right={
              manager ? (
                <Pressable accessibilityRole="button" onPress={() => setPicking((p) => !p)}>
                  <ThemedText type="smallStrong" themeColor="accent">
                    {picking ? 'Done' : 'Pin a trip'}
                  </ThemedText>
                </Pressable>
              ) : undefined
            }>
            Group climbs
          </SectionTitle>
          {picking ? (
            <FadeInView>
              <Card style={styles.picker}>
                <ThemedText type="small" themeColor="textSecondary">
                  Pin a departure so members can book it together.
                </ThemedText>
                {pinnable.loading ? (
                  <ActivityIndicator />
                ) : (
                  (pinnable.data ?? []).map((e) => {
                    const pinned = g.trips.some((t) => t.id === e.id);
                    return (
                      <Pressable
                        key={e.id}
                        accessibilityRole="button"
                        disabled={busy}
                        onPress={() =>
                          act(
                            () => groups.pin(g.id, e.id, !pinned),
                            pinned ? undefined : haptic.success,
                          )
                        }
                        style={[styles.pinRow, { borderTopColor: theme.border }]}>
                        <View style={styles.flex}>
                          <ThemedText type="smallStrong" themeColor="textHeading">
                            {e.trail.name}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary">
                            {e.title} · {dateRange(e.start_date, e.end_date)}
                          </ThemedText>
                        </View>
                        <Icon
                          name={pinned ? 'pin' : 'pin-outline'}
                          size={20}
                          color={pinned ? 'accent' : 'textMuted'}
                        />
                      </Pressable>
                    );
                  })
                )}
              </Card>
            </FadeInView>
          ) : null}
          {g.trips.length ? (
            g.trips.map((t, i) => (
              <EnterItem key={t.id} index={i}>
                <PressableScale
                  accessibilityRole="link"
                  onPress={() =>
                    router.push({ pathname: '/trail/[slug]', params: { slug: t.trail_slug } })
                  }>
                  <Card style={styles.trip}>
                    <TrailImage slug={t.trail_slug} photo={t.photo_path} style={styles.tripPhoto}>
                      <View style={styles.going}>
                        <Icon name="account-group" size={14} color="onPrimary" />
                        <ThemedText type="label" style={styles.white}>
                          {t.joiners
                            ? `${plural(t.joiners, 'MEMBER')} GOING`
                            : 'BE THE FIRST TO BOOK'}
                        </ThemedText>
                      </View>
                    </TrailImage>
                    <View style={styles.tripBody}>
                      <ThemedText type="label" themeColor="accent">
                        {dateRange(t.start_date, t.end_date).toUpperCase()}
                      </ThemedText>
                      <ThemedText type="headlineSm" themeColor="textHeading">
                        {t.trail_name}
                      </ThemedText>
                      <ThemedText type="small" themeColor="textSecondary">
                        {t.title} · {plural(t.seats_left, 'seat')} left
                      </ThemedText>
                      <View style={styles.tripFoot}>
                        <ThemedText type="price" themeColor="accent">
                          {peso(t.price_php)}
                        </ThemedText>
                        {t.seats_left > 0 ? (
                          <Button
                            size="sm"
                            label="Book with the group"
                            variant="accent"
                            onPress={() =>
                              router.push({
                                pathname: '/book/[expeditionId]',
                                params: { expeditionId: t.id },
                              })
                            }
                          />
                        ) : (
                          <Badge label="Full" />
                        )}
                      </View>
                    </View>
                  </Card>
                </PressableScale>
              </EnterItem>
            ))
          ) : (
            <ThemedText themeColor="textSecondary">
              {manager
                ? 'Pin a departure and members can book it together.'
                : 'No group climbs pinned yet.'}
            </ThemedText>
          )}

          <SectionTitle icon="account-multiple-outline">
            {`Members (${g.member_count})`}
          </SectionTitle>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.members}>
            {g.members.slice(0, 30).map((m) => (
              <Pressable
                key={m.id}
                accessibilityRole="link"
                accessibilityLabel={`${m.name}, ${m.role}`}
                onPress={() => router.push({ pathname: '/hiker/[id]', params: { id: m.id } })}
                style={styles.member}>
                <Avatar name={m.name} size={52} tone={m.role === 'member' ? 'accent' : 'primary'} />
                <ThemedText type="small" themeColor="textHeading" numberOfLines={1}>
                  {m.name}
                </ThemedText>
                {m.role !== 'member' ? (
                  <ThemedText type="label" themeColor="success">
                    {m.role.toUpperCase()}
                  </ThemedText>
                ) : null}
              </Pressable>
            ))}
          </ScrollView>

          <SectionTitle icon="forum-outline">Group posts</SectionTitle>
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
                    showGroup={false}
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
            <ThemedText themeColor="textSecondary">
              {member ? 'Nothing posted yet. Start the conversation.' : 'No posts yet.'}
            </ThemedText>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Requests({
  group,
  busy,
  onReview,
}: {
  group: GroupDetail;
  busy: boolean;
  onReview: (user: string, approve: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Card tone="warmBackground" style={[styles.requests, { borderColor: theme.warmBorder }]}>
      <View style={styles.row}>
        <Icon name="account-clock-outline" size={22} color="warmText" />
        <ThemedText type="headlineSm" themeColor="warmText">
          {plural(group.requests.length, 'request')} to join
        </ThemedText>
      </View>
      {group.requests.map((r) => (
        <View key={r.id} style={styles.request}>
          <Avatar name={r.name} size={36} tone="accent" />
          <ThemedText type="bodyStrong" themeColor="textHeading" style={styles.flex}>
            {r.name}
          </ThemedText>
          <Button
            size="sm"
            variant="outline"
            label="Decline"
            disabled={busy}
            onPress={() => onReview(r.id, false)}
          />
          <Button size="sm" label="Accept" disabled={busy} onPress={() => onReview(r.id, true)} />
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  white: { color: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { padding: Spacing.three, paddingBottom: Spacing.six, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  header: { padding: 0, gap: 0, overflow: 'hidden' },
  banner: { height: 104, padding: Spacing.three - 4 },
  bannerTop: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.two },
  headerBody: {
    paddingHorizontal: Spacing.three + 4,
    paddingBottom: Spacing.three + 4,
    gap: Spacing.two,
  },
  markRing: {
    alignSelf: 'flex-start',
    marginTop: -40,
    padding: 4,
    borderRadius: 26,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 6px 16px -6px rgba(1, 45, 29, 0.35)',
  },
  requests: { borderWidth: 1, gap: Spacing.three - 4 },
  request: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  picker: { gap: 0 },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three - 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  trip: { padding: 0, gap: 0, overflow: 'hidden' },
  tripPhoto: { height: 132, justifyContent: 'flex-end' },
  going: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    margin: Spacing.three - 4,
    backgroundColor: 'rgba(1, 45, 29, 0.85)',
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tripBody: { padding: Spacing.three, gap: 3 },
  tripFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.two,
  },
  bleed: { marginHorizontal: -Spacing.three, flexGrow: 0 },
  members: { paddingHorizontal: Spacing.three, gap: Spacing.three },
  member: { width: 68, alignItems: 'center', gap: 4 },
});
