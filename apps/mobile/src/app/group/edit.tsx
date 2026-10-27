import type { GroupJoinPolicy } from '@akyatph/schemas';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';

import { haptic, Segments } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useLoader } from '@/hooks/use-loader';
import { useTheme } from '@/hooks/use-theme';
import { fetchGroup, groups } from '@/lib/community';
import { errorMessage } from '@/lib/errors';
import { useSession } from '@/lib/session';

const POLICIES: { key: GroupJoinPolicy; label: string }[] = [
  { key: 'open', label: 'Open to all' },
  { key: 'approval', label: 'By request' },
];

/** Starts a hiking club, or edits one (?id=) for its owners and admins. */
export default function GroupEditScreen() {
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { session } = useSession();
  const existing = useLoader(id ?? null, () => fetchGroup(id!));
  const loaded = existing.data;

  if (id && existing.loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!session || (id && !loaded)) {
    return (
      <View style={[styles.center, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary">
          {session ? "This group couldn't load." : 'Sign in to start a club.'}
        </ThemedText>
      </View>
    );
  }
  // Keyed by the group, so the form starts from its saved details.
  return <GroupForm key={loaded?.id ?? 'new'} group={loaded ?? null} />;
}

function GroupForm({ group }: { group: Awaited<ReturnType<typeof fetchGroup>> }) {
  const theme = useTheme();
  const [name, setName] = useState(group?.name ?? '');
  const [about, setAbout] = useState(group?.about ?? '');
  const [region, setRegion] = useState(group?.home_region ?? '');
  const [policy, setPolicy] = useState<GroupJoinPolicy>(group?.join_policy ?? 'open');
  const [busy, setBusy] = useState(false);
  const owner = group?.my_role === 'owner';

  async function save() {
    if (name.trim().length < 3) {
      Alert.alert('Name the group', 'Use at least 3 characters.');
      return;
    }
    setBusy(true);
    try {
      if (group) {
        await groups.update(group.id, name, about, region, policy);
        haptic.success();
        router.back();
      } else {
        const id = await groups.create(name, about, region, policy);
        haptic.success();
        router.replace({ pathname: '/group/[id]', params: { id: String(id) } });
      }
    } catch (e) {
      Alert.alert("Couldn't save", errorMessage(e));
      setBusy(false);
    }
  }

  function remove() {
    if (!group) return;
    Alert.alert(`Delete ${group.name}?`, 'Its posts and pinned trips go too. Bookings stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          groups.remove(group.id).then(
            () => router.dismissTo('/community'),
            (e) => Alert.alert("Couldn't delete", errorMessage(e)),
          ),
      },
    ]);
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.flex, { backgroundColor: theme.background }]}>
      <Stack.Screen options={{ title: group ? 'Edit group' : 'Start a club' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.inner}>
          <Card style={styles.form}>
            <Field
              label="Group name"
              placeholder="Cordillera Weekend Warriors"
              value={name}
              onChangeText={setName}
              maxLength={60}
            />
            <Field
              label="About"
              placeholder="Who you are, the climbs you like, how often you go"
              value={about}
              onChangeText={setAbout}
              maxLength={500}
              multiline
              style={styles.multiline}
            />
            <Field
              label="Home region (optional)"
              placeholder="Benguet, Metro Manila…"
              value={region}
              onChangeText={setRegion}
              maxLength={60}
            />
            <View style={styles.policy}>
              <ThemedText type="smallStrong" themeColor="textSecondary">
                Who can join
              </ThemedText>
              <Segments options={POLICIES} value={policy} onChange={setPolicy} />
              <ThemedText type="small" themeColor="textMuted">
                {policy === 'open'
                  ? 'Anyone joins at once.'
                  : 'Hikers ask to join, and you or a group admin accept them.'}
              </ThemedText>
            </View>
            <Button
              label={group ? 'Save changes' : 'Start the club'}
              icon={group ? 'content-save-outline' : 'account-group-outline'}
              busy={busy}
              onPress={save}
            />
          </Card>
          {group && owner ? (
            <Button
              label="Delete group"
              variant="danger"
              icon="trash-can-outline"
              onPress={remove}
            />
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.four },
  content: { padding: Spacing.three, paddingBottom: Spacing.six, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, gap: Spacing.three },
  form: { gap: Spacing.three },
  multiline: { minHeight: 96, paddingTop: 12, textAlignVertical: 'top' },
  policy: { gap: Spacing.two },
});
