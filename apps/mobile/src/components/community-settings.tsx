import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Switch, View } from 'react-native';

import { haptic } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Field, Icon } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';

/**
 * What other hikers see: a first name and last initial always, a short bio, and the
 * hiker's summits, badges, and totals only if they turn them on.
 */
export function CommunitySettings({
  userId,
  bio: savedBio,
  showClimbs,
  onChanged,
}: {
  userId: string;
  bio: string | null;
  showClimbs: boolean;
  onChanged: () => void;
}) {
  const theme = useTheme();
  const [bio, setBio] = useState(savedBio ?? '');
  const [picked, setPicked] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const changed = bio.trim() !== (savedBio ?? '');

  async function saveBio() {
    setSaving(true);
    setNote(null);
    const { error } = await supabase
      .from('profiles')
      .update({ bio: bio.trim() || null })
      .eq('id', userId);
    setSaving(false);
    if (error) {
      setNote({ text: "Your bio didn't save. Try again.", error: true });
      return;
    }
    haptic.success();
    setNote({ text: 'Saved.', error: false });
    onChanged();
  }

  async function toggle(next: boolean) {
    setPicked(next);
    const { error } = await supabase
      .from('profiles')
      .update({ show_climbs: next })
      .eq('id', userId);
    if (error) {
      setPicked(null);
      setNote({ text: "That didn't save. Try again.", error: true });
    } else onChanged();
  }

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Icon name="account-eye-outline" size={22} color="textHeading" />
        <ThemedText type="headline" themeColor="textHeading">
          Your public profile
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        Other hikers see your first name and last initial on your posts. Your phone, email, and
        bookings stay private.
      </ThemedText>
      <Field
        label="Bio"
        placeholder="Weekend hiker from Baguio. Sea of clouds chaser."
        value={bio}
        maxLength={160}
        onChangeText={(v) => {
          setBio(v);
          setNote(null);
        }}
      />
      {changed ? (
        <Button
          label="Save bio"
          size="sm"
          icon="content-save-outline"
          busy={saving}
          onPress={saveBio}
        />
      ) : null}
      <View style={[styles.switchRow, { borderTopColor: theme.border }]}>
        <View style={styles.flex}>
          <ThemedText type="bodyStrong" themeColor="textHeading">
            Show my climbs
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            Your summits, badges, and totals on your public profile.
          </ThemedText>
        </View>
        <Switch
          accessibilityLabel="Show my climbs on my public profile"
          value={picked ?? showClimbs}
          onValueChange={toggle}
          trackColor={{ true: theme.primary, false: theme.borderStrong }}
          thumbColor={Platform.OS === 'android' ? theme.card : undefined}
        />
      </View>
      {note ? (
        <ThemedText
          type="smallStrong"
          themeColor={note.error ? 'danger' : 'success'}
          accessibilityLiveRegion="polite">
          {note.text}
        </ThemedText>
      ) : null}
      <Pressable
        accessibilityRole="link"
        onPress={() => router.push({ pathname: '/hiker/[id]', params: { id: userId } })}
        style={styles.link}>
        <ThemedText type="smallStrong" themeColor="accent">
          See your public profile
        </ThemedText>
        <Icon name="chevron-right" size={18} color="accent" />
      </Pressable>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.one + 2 },
  flex: { flex: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three,
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2, alignSelf: 'flex-start' },
});
