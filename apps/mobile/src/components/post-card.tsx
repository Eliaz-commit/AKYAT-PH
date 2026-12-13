import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { EASE_OUT, PressableScale, haptic } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Badge, Card, Icon } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  deletePost,
  postPhotoUri,
  reportPost,
  setBlocked,
  setLiked,
  type Post,
} from '@/lib/community';
import { errorMessage } from '@/lib/errors';
import { formatDate, timeAgo } from '@/lib/format';

const REASONS = ['Spam', 'Harassment or hate', 'Unsafe or false trail info', 'Not about hiking'];

/**
 * A summit log in the feed: who, when, where, the photos, the words, and likes and
 * comments. `detail` shows the whole text and doesn't link to itself.
 */
export function PostCard({
  post,
  liked: likedAtFirst,
  userId,
  detail,
  showGroup = true,
  onChanged,
}: {
  post: Post;
  liked: boolean;
  userId: string | null;
  detail?: boolean;
  showGroup?: boolean;
  /** Called after the post is deleted or its author blocked, to refetch. */
  onChanged?: () => void;
}) {
  const theme = useTheme();
  const [liked, setLikedState] = useState(likedAtFirst);
  const [likes, setLikes] = useState(post.like_count);
  const mine = userId === post.author_id;
  const open = () => router.push({ pathname: '/post/[id]', params: { id: post.id } });

  async function toggleLike() {
    if (!userId) {
      router.navigate('/account');
      return;
    }
    const next = !liked;
    setLikedState(next);
    setLikes((n) => n + (next ? 1 : -1));
    try {
      await setLiked(post.id, next);
    } catch {
      setLikedState(!next);
      setLikes((n) => n + (next ? -1 : 1));
    }
  }

  function more() {
    if (mine) {
      Alert.alert('Delete this post?', 'It goes for good, with its photos and comments.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            deletePost(post).then(
              () => {
                if (detail) router.back();
                onChanged?.();
              },
              (e) => Alert.alert("Couldn't delete", errorMessage(e)),
            ),
        },
      ]);
      return;
    }
    if (!userId) {
      router.navigate('/account');
      return;
    }
    Alert.alert(post.author_name, undefined, [
      { text: 'Report post', onPress: report },
      {
        text: `Block ${post.author_name}`,
        style: 'destructive',
        onPress: () =>
          setBlocked(post.author_id, true).then(
            () => {
              haptic.tap();
              if (detail) router.back();
              onChanged?.();
            },
            (e) => Alert.alert("Couldn't block", errorMessage(e)),
          ),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  function report() {
    Alert.alert('What’s wrong with it?', 'AkyatPH admins review every report.', [
      ...REASONS.map((reason) => ({
        text: reason,
        onPress: () =>
          reportPost(post.id, reason).then(
            () => Alert.alert('Thanks for telling us', 'An admin will look at it.'),
            (e) => Alert.alert("Couldn't report", errorMessage(e)),
          ),
      })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  }

  return (
    <Card tone="background" style={styles.card}>
      <View style={styles.head}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${post.author_name}'s profile`}
          onPress={() => router.push({ pathname: '/hiker/[id]', params: { id: post.author_id } })}
          style={styles.author}>
          <Avatar name={post.author_name} size={42} tone={post.verified ? 'primary' : 'accent'} />
          <View style={styles.flex}>
            <View style={styles.nameRow}>
              <ThemedText type="bodyStrong" themeColor="textHeading" numberOfLines={1}>
                {post.author_name}
              </ThemedText>
              {post.verified ? <Icon name="check-decagram" size={16} color="success" /> : null}
            </View>
            <ThemedText type="small" themeColor="textMuted" numberOfLines={1}>
              {timeAgo(post.created_at)}
              {showGroup && post.group ? ` · ${post.group.name}` : ''}
            </ThemedText>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="More options"
          hitSlop={10}
          onPress={more}>
          <Icon name="dots-horizontal" size={22} color="textMuted" />
        </Pressable>
      </View>

      {post.trail || post.verified ? (
        <View style={styles.tags}>
          {post.trail ? (
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                router.push({ pathname: '/trail/[slug]', params: { slug: post.trail!.slug } })
              }
              style={[styles.trail, { backgroundColor: theme.surfaceLow }]}>
              <Icon name="triangle" size={10} color="accent" />
              <ThemedText type="smallStrong" themeColor="textHeading" numberOfLines={1}>
                {post.trail.name}
              </ThemedText>
              <ThemedText type="small" themeColor="textMuted">
                {post.trail.masl.toLocaleString('en-PH')} m
              </ThemedText>
            </Pressable>
          ) : null}
          {post.verified ? (
            <Badge
              label={
                post.summited_on ? `Summited ${formatDate(post.summited_on)}` : 'Verified summit'
              }
              tone="success"
              icon="check-decagram"
            />
          ) : null}
        </View>
      ) : null}

      {post.photo_paths.length ? (
        <PostPhotos
          paths={post.photo_paths}
          open={detail ? undefined : open}
          signedIn={!!userId}
          like={() => {
            if (!liked) void toggleLike();
          }}
        />
      ) : null}

      <Pressable disabled={detail} onPress={open}>
        <ThemedText numberOfLines={detail ? undefined : 6}>{post.body}</ThemedText>
      </Pressable>

      <View style={[styles.actions, { borderTopColor: theme.border }]}>
        <LikeButton liked={liked} count={likes} onPress={toggleLike} />
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={`${post.comment_count} comments`}
          disabled={detail}
          onPress={open}
          style={styles.action}>
          <Icon name="comment-outline" size={21} color="textSecondary" />
          <ThemedText type="smallStrong" themeColor="textSecondary">
            {post.comment_count || 'Comment'}
          </ThemedText>
        </PressableScale>
      </View>
    </Card>
  );
}

/** A second tap on a photo likes the post. Only the heart button can undo a like. */
function PostPhotos({
  paths,
  open,
  signedIn,
  like,
}: {
  paths: string[];
  open?: () => void;
  signedIn: boolean;
  like: () => void;
}) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reduce = useReducedMotion();
  const burst = useSharedValue(0);
  const heart = useAnimatedStyle(() => ({
    opacity: burst.get(),
    transform: [{ scale: 0.62 + 0.38 * burst.get() }],
  }));
  const clearTap = useCallback(() => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useFocusEffect(useCallback(() => clearTap, [clearTap]));

  function tap() {
    if (!signedIn) {
      open?.();
      return;
    }
    if (timer.current === null) {
      timer.current = setTimeout(() => {
        timer.current = null;
        open?.();
      }, 260);
      return;
    }
    clearTap();
    like();
    haptic.tap();
    if (!reduce) {
      burst.set(
        withSequence(
          withTiming(1, { duration: 160, easing: EASE_OUT }),
          withDelay(180, withTiming(0, { duration: 220 })),
        ),
      );
    }
  }
  return (
    <Pressable
      accessibilityRole={open ? 'link' : undefined}
      accessible={!!open}
      accessibilityLabel={open ? 'Open post photos' : undefined}
      accessibilityHint={signedIn ? 'Tap twice to like the post' : undefined}
      disabled={!open && !signedIn}
      onPress={tap}>
      <Photos paths={paths} />
      <Animated.View
        pointerEvents="none"
        aria-hidden
        style={[StyleSheet.absoluteFill, styles.photoHeart, heart]}>
        <Icon name="heart" color="onPrimary" size={78} />
      </Animated.View>
    </Pressable>
  );
}

/** One to four photos: one wide, two side by side, or a grid. */
function Photos({ paths }: { paths: string[] }) {
  const one = paths.length === 1;
  return (
    <View style={[styles.photos, one && styles.photosOne]}>
      {paths.map((path, i) => (
        <Image
          key={path}
          source={{ uri: postPhotoUri(path) }}
          contentFit="cover"
          transition={150}
          cachePolicy="memory-disk"
          accessibilityLabel={`Photo ${i + 1} of ${paths.length}`}
          style={[
            styles.photo,
            one
              ? styles.photoOne
              : paths.length === 3 && i === 0
                ? styles.photoTall
                : styles.photoHalf,
          ]}
        />
      ))}
    </View>
  );
}

/** A heart that pops when liked, with the count beside it. */
function LikeButton({
  liked,
  count,
  onPress,
}: {
  liked: boolean;
  count: number;
  onPress: () => void;
}) {
  const reduce = useReducedMotion();
  const pop = useSharedValue(1);
  const heart = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={liked ? `Unlike, ${count} likes` : `Like, ${count} likes`}
      accessibilityState={{ selected: liked }}
      onPress={() => {
        if (!liked) {
          haptic.tap();
          if (!reduce) {
            pop.set(
              withSequence(
                withTiming(1.3, { duration: 120, easing: EASE_OUT }),
                withTiming(1, { duration: 220, easing: EASE_OUT }),
              ),
            );
          }
        }
        onPress();
      }}
      style={styles.action}>
      <Animated.View style={heart}>
        <Icon
          name={liked ? 'heart' : 'heart-outline'}
          size={22}
          color={liked ? 'primary' : 'textSecondary'}
        />
      </Animated.View>
      <ThemedText type="smallStrong" themeColor={liked ? 'primary' : 'textSecondary'}>
        {count || 'Like'}
      </ThemedText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 0, borderRadius: 0, padding: 0, gap: Spacing.three - 4, overflow: 'hidden' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingTop: Spacing.three,
  },
  author: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4 },
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.two,
  },
  trail: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: '100%',
  },
  photoHeart: { alignItems: 'center', justifyContent: 'center' },
  photos: {
    borderRadius: Radius.lg,
    overflow: 'hidden',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 2,
  },
  photosOne: { flexWrap: 'nowrap' },
  photo: { backgroundColor: '#1B4332' },
  photoOne: { width: '100%', aspectRatio: 4 / 3 },
  photoHalf: { width: '49.7%', aspectRatio: 1 },
  photoTall: { width: '100%', aspectRatio: 2 },
  actions: {
    flexDirection: 'row',
    gap: Spacing.four,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingVertical: Spacing.two + 2,
  },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
});
