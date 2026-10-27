import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { GroupCard } from '@/components/group-card';
import { EnterItem, PressableScale, Segments, Skeleton } from '@/components/motion';
import { NotificationBell } from '@/components/notification-bell';
import { PostCard } from '@/components/post-card';
import { ThemedText } from '@/components/themed-text';
import { AppHeader, Avatar, Button, Card, Icon, IconTile, SectionTitle } from '@/components/ui';
import { BottomTabInset, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useFeed } from '@/hooks/use-feed';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { fetchGroups } from '@/lib/community';
import { useSession } from '@/lib/session';

type Pane = 'feed' | 'following' | 'groups';

const PANES: { key: Pane; label: string }[] = [
  { key: 'feed', label: 'Feed' },
  { key: 'following', label: 'Following' },
  { key: 'groups', label: 'Groups' },
];

export default function CommunityScreen() {
  const theme = useTheme();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const [pane, setPane] = useState<Pane>('feed');
  const feed = useFeed(pane === 'groups' ? null : { following: pane === 'following' }, userId);
  const groups = useLoader(pane === 'groups' ? `groups:${userId ?? ''}` : null, () =>
    fetchGroups(userId),
  );

  // Back from posting or a group page: show what changed.
  const { reload: reloadFeed } = feed;
  const { reload: reloadGroups } = groups;
  useFocusEffect(
    useCallback(() => {
      reloadFeed();
      reloadGroups();
    }, [reloadFeed, reloadGroups]),
  );

  const refreshing = pane === 'groups' ? groups.refreshing : feed.refreshing;
  const refresh = pane === 'groups' ? groups.refresh : feed.refresh;
  const name = session?.user.user_metadata?.full_name;

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
          <AppHeader screen="Community" right={<NotificationBell />} />

          <View style={styles.intro}>
            <ThemedText type="label" themeColor="accent">
              SUMMIT LOGS · CLUBS · JOINERS
            </ThemedText>
            <ThemedText type="display" themeColor="textHeading">
              The trail, together
            </ThemedText>
          </View>

          <Segments options={PANES} value={pane} onChange={setPane} />

          {pane === 'groups' ? (
            <GroupsPane
              data={groups.data}
              loading={groups.loading}
              error={groups.error}
              signedIn={!!userId}
            />
          ) : (
            <>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel="Share a summit log"
                onPress={() => router.push(userId ? '/post/new' : '/account')}>
                <Card style={styles.composer}>
                  <Avatar name={typeof name === 'string' ? name : ''} size={40} />
                  <ThemedText themeColor="textMuted" style={styles.flex}>
                    {userId ? 'Share a summit log…' : 'Sign in to share your climbs'}
                  </ThemedText>
                  <View style={[styles.camera, { backgroundColor: theme.accent }]}>
                    <Icon name="camera-plus-outline" size={20} color="onPrimary" />
                  </View>
                </Card>
              </PressableScale>

              {feed.loading ? (
                [0, 1].map((i) => <Skeleton key={i} style={styles.skeleton} />)
              ) : feed.error ? (
                <ThemedText themeColor="textSecondary">
                  The feed couldn&apos;t load. Pull down to try again.
                </ThemedText>
              ) : feed.posts.length === 0 ? (
                pane === 'following' ? (
                  <Empty
                    icon="account-heart-outline"
                    title={userId ? 'No one followed yet' : 'Sign in to follow hikers'}
                    body={
                      userId
                        ? 'Follow hikers from their posts to see their climbs here.'
                        : 'Then their summit logs show up here.'
                    }
                    action={
                      userId ? (
                        <Button label="Browse the feed" onPress={() => setPane('feed')} />
                      ) : (
                        <Button label="Sign in" onPress={() => router.navigate('/account')} />
                      )
                    }
                  />
                ) : (
                  <Empty
                    icon="image-filter-hdr"
                    title="No summit logs yet"
                    body="Be the first to share a climb."
                    action={
                      <Button
                        label="Share a summit log"
                        icon="camera-plus-outline"
                        onPress={() => router.push(userId ? '/post/new' : '/account')}
                      />
                    }
                  />
                )
              ) : (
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
              )}
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

function GroupsPane({
  data,
  loading,
  error,
  signedIn,
}: {
  data: Awaited<ReturnType<typeof fetchGroups>> | undefined;
  loading: boolean;
  error: boolean;
  signedIn: boolean;
}) {
  const theme = useTheme();
  return (
    <>
      <PressableScale
        accessibilityRole="button"
        onPress={() => router.push(signedIn ? '/group/edit' : '/account')}>
        <Card tone="primary" style={styles.start}>
          <View style={[styles.startIcon, { backgroundColor: 'rgba(255, 255, 255, 0.14)' }]}>
            <Icon name="account-group-outline" size={24} color="onPrimary" />
          </View>
          <View style={styles.flex}>
            <ThemedText type="headlineSm" style={styles.white}>
              Start a hiking club
            </ThemedText>
            <ThemedText type="small" themeColor="primarySoft">
              Gather your barkada, pin trips, and book them together.
            </ThemedText>
          </View>
          <Icon name="plus-circle" size={28} color="accentBright" />
        </Card>
      </PressableScale>

      {loading ? (
        [0, 1, 2].map((i) => <Skeleton key={i} style={styles.skeletonGroup} />)
      ) : error || !data ? (
        <ThemedText themeColor="textSecondary">
          Groups couldn&apos;t load. Pull down to try again.
        </ThemedText>
      ) : (
        <>
          {data.joined.length || data.pending.length ? (
            <>
              <SectionTitle icon="account-group">Your groups</SectionTitle>
              {data.joined.map((g, i) => (
                <EnterItem key={g.id} index={i}>
                  <GroupCard group={g} status="active" />
                </EnterItem>
              ))}
              {data.pending.map((g, i) => (
                <EnterItem key={g.id} index={data.joined.length + i}>
                  <GroupCard group={g} status="pending" />
                </EnterItem>
              ))}
            </>
          ) : null}
          <SectionTitle icon="compass-outline">Find a club</SectionTitle>
          {data.others.length ? (
            data.others.map((g, i) => (
              <EnterItem key={g.id} index={i}>
                <GroupCard group={g} />
              </EnterItem>
            ))
          ) : (
            <View style={[styles.note, { backgroundColor: theme.surfaceLow }]}>
              <ThemedText type="small" themeColor="textSecondary">
                {data.joined.length
                  ? "You're in every club so far."
                  : 'No clubs yet. Start the first one.'}
              </ThemedText>
            </View>
          )}
          <View style={[styles.note, { backgroundColor: theme.surfaceLow }]}>
            <Icon name="handshake-outline" size={18} color="primary" />
            <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
              Every club follows park permits and Leave No Trace. Book group climbs with verified
              operators so permits are handled.
            </ThemedText>
          </View>
        </>
      )}
    </>
  );
}

function Empty({
  icon,
  title,
  body,
  action,
}: {
  icon: 'account-heart-outline' | 'image-filter-hdr';
  title: string;
  body: string;
  action: ReactNode;
}) {
  return (
    <Card style={styles.empty}>
      <IconTile name={icon} size={56} background="primarySoft" color="primary" />
      <ThemedText type="headlineSm" themeColor="textHeading">
        {title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
        {body}
      </ThemedText>
      {action}
    </Card>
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
  intro: { gap: 2, marginTop: Spacing.two },
  flex: { flex: 1 },
  white: { color: '#FFFFFF' },
  center: { textAlign: 'center' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  camera: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeleton: { height: 360 },
  skeletonGroup: { height: 104 },
  start: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  startIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    flexDirection: 'row',
    gap: Spacing.two,
    alignItems: 'flex-start',
    borderRadius: Radius.md,
    padding: Spacing.three - 4,
  },
  empty: { alignItems: 'center', gap: Spacing.three - 4, paddingVertical: Spacing.four },
});
