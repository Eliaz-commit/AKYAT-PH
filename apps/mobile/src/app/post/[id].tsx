import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EnterItem, haptic } from '@/components/motion';
import { PostCard } from '@/components/post-card';
import { ThemedText } from '@/components/themed-text';
import { Avatar, Button, Icon, SectionTitle } from '@/components/ui';
import { MaxContentWidth, Radius, Shadow, Spacing, Type } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { addComment, deleteComment, fetchPost } from '@/lib/community';
import { errorMessage } from '@/lib/errors';
import { timeAgo } from '@/lib/format';
import { useSession } from '@/lib/session';

export default function PostScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const loader = useLoader(id ? `${id}:${userId ?? ''}` : null, () => fetchPost(id, userId));
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  if (loader.loading || loader.error || !loader.data) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        {loader.loading ? (
          <ActivityIndicator />
        ) : (
          <ThemedText themeColor="textSecondary">
            {loader.error ? "This post couldn't load." : 'This post is gone.'}
          </ThemedText>
        )}
      </View>
    );
  }

  const { post, liked, comments } = loader.data;

  async function send() {
    setSending(true);
    try {
      await addComment(post.id, draft);
      haptic.tap();
      setDraft('');
      loader.reload();
    } catch (e) {
      Alert.alert("Couldn't comment", errorMessage(e));
    } finally {
      setSending(false);
    }
  }

  function remove(commentId: string) {
    Alert.alert('Delete this comment?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          deleteComment(commentId).then(loader.reload, (e) =>
            Alert.alert("Couldn't delete", errorMessage(e)),
          ),
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
      style={[styles.flex, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={loader.refreshing} onRefresh={loader.refresh} />
        }>
        <View style={styles.inner}>
          <PostCard
            post={post}
            liked={liked}
            userId={userId}
            detail
            onChanged={() => router.back()}
          />

          <SectionTitle icon="comment-text-multiple-outline">
            {comments.length ? `Comments (${comments.length})` : 'Comments'}
          </SectionTitle>
          {comments.length === 0 ? (
            <ThemedText themeColor="textSecondary">
              No comments yet. Say something nice about the climb.
            </ThemedText>
          ) : (
            comments.map((c, i) => {
              const canDelete = c.author_id === userId || post.author_id === userId;
              return (
                <EnterItem key={c.id} index={i} animate={i < 8}>
                  <Pressable
                    onLongPress={canDelete ? () => remove(c.id) : undefined}
                    accessibilityHint={canDelete ? 'Long press to delete' : undefined}
                    style={styles.comment}>
                    <Pressable
                      accessibilityRole="link"
                      accessibilityLabel={`${c.author_name}'s profile`}
                      onPress={() =>
                        router.push({ pathname: '/hiker/[id]', params: { id: c.author_id } })
                      }>
                      <Avatar name={c.author_name} size={34} tone="accent" />
                    </Pressable>
                    <View style={[styles.bubble, { backgroundColor: theme.card }, Shadow.card]}>
                      <View style={styles.commentHead}>
                        <ThemedText type="smallStrong" themeColor="textHeading">
                          {c.author_name}
                        </ThemedText>
                        <ThemedText type="small" themeColor="textMuted">
                          {timeAgo(c.created_at)}
                        </ThemedText>
                      </View>
                      <ThemedText>{c.body}</ThemedText>
                    </View>
                  </Pressable>
                </EnterItem>
              );
            })
          )}
        </View>
      </ScrollView>

      <View
        style={[
          styles.bar,
          {
            backgroundColor: theme.card,
            borderTopColor: theme.border,
            paddingBottom: Math.max(insets.bottom, Spacing.two + 2),
          },
        ]}>
        {userId ? (
          <View style={styles.barInner}>
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="Add a comment…"
              placeholderTextColor={theme.textMuted}
              maxLength={500}
              multiline
              accessibilityLabel="Your comment"
              style={[styles.input, { backgroundColor: theme.surfaceLow, color: theme.text }]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Send comment"
              disabled={!draft.trim() || sending}
              onPress={send}
              style={[
                styles.send,
                { backgroundColor: theme.primary },
                (!draft.trim() || sending) && styles.disabled,
              ]}>
              {sending ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Icon name="send" size={18} color="onPrimary" />
              )}
            </Pressable>
          </View>
        ) : (
          <Button
            label="Sign in to comment"
            variant="outline"
            onPress={() => router.navigate('/account')}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: Spacing.three, paddingBottom: Spacing.five, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  comment: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  bubble: { flex: 1, borderRadius: Radius.lg, padding: Spacing.three - 4, gap: 2 },
  commentHead: { flexDirection: 'row', justifyContent: 'space-between', gap: Spacing.two },
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.two + 2,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
  },
  barInner: {
    width: '100%',
    maxWidth: MaxContentWidth,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
  },
  input: {
    flex: 1,
    ...Type.body,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 10,
    maxHeight: 120,
  },
  send: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.4 },
});
