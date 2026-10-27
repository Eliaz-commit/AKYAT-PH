import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CountUp, EASE_OUT } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Badge, Card, Icon, IconTile, Notice, type IconName } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { plantName, type FloraNote, type PlantMatch } from '@/lib/flora';

/** Scientific names are set in italics, in a serif like the Stitch design. */
export const scientificStyle = {
  fontFamily: Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia, serif' }),
  fontStyle: 'italic',
} as const;

/** Below this, Pl@ntNet is guessing. */
const UNSURE_SCORE = 0.2;

/**
 * A photographed plant and what it is: the layout of both a fresh identification and a
 * saved find. The screen supplies the actions (save, remove).
 */
export function PlantResult({
  photo,
  match,
  note,
  others,
  place,
  onPickOther,
  actions,
  footer,
}: {
  /** A local file or a signed URL, with a stable cache key for signed URLs. */
  photo: { uri: string; cacheKey?: string };
  match: PlantMatch;
  note?: FloraNote;
  others: PlantMatch[];
  /** "Mt. Pulag · Oct 12, 2026" */
  place: string;
  /** Lets the hiker pick a runner-up as the right answer. */
  onPickOther?: (index: number) => void;
  actions: ReactNode;
  footer?: ReactNode;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const name = plantName(match, note);
  const english = note?.common_name ?? match.commonName;
  const family = note?.family ?? match.family;
  const subtitle = [
    english && english !== name ? `Also called ${english}` : null,
    family ? `Family ${family}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const facts: [IconName, string, string][] = [];
  if (note?.plant_type) facts.push(['sprout-outline', 'Type', note.plant_type]);
  if (note?.blooms) facts.push(['calendar-blank-outline', 'Blooms', note.blooms]);
  if (note?.habitat) facts.push(['pine-tree', 'Habitat', note.habitat]);

  // The sheet rises over the photo as the result opens, and the match counts up.
  const reduce = useReducedMotion();
  const risen = useSharedValue(0);
  useEffect(() => {
    risen.set(withDelay(80, withTiming(1, { duration: 420, easing: EASE_OUT })));
  }, [risen]);
  const rise = useAnimatedStyle(() => ({
    opacity: risen.get(),
    transform: [{ translateY: reduce ? 0 : (1 - risen.get()) * 48 }],
  }));
  const sure = match.score >= UNSURE_SCORE;

  return (
    <ScrollView
      style={{ backgroundColor: theme.card }}
      contentContainerStyle={{ paddingBottom: insets.bottom + Spacing.five }}>
      <View style={[styles.hero, { height: 320 + insets.top }]}>
        <Image
          source={photo}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          accessibilityLabel={`Photo of ${name}`}
        />
        <LinearGradient
          colors={['rgba(0,0,0,0.55)', 'rgba(0,0,0,0)']}
          style={[styles.topScrim, { height: insets.top + 96 }]}
        />
        <View style={styles.placeChip}>
          <Icon name="map-marker" size={14} color="primarySoft" />
          <ThemedText type="smallStrong" style={styles.onPhoto} numberOfLines={1}>
            {place}
          </ThemedText>
        </View>
      </View>

      <Animated.View style={[styles.sheet, { backgroundColor: theme.card }, rise]}>
        <View style={[styles.handle, { backgroundColor: theme.border }]} />

        <View style={styles.badges}>
          <View
            style={[styles.match, { backgroundColor: sure ? theme.primary : theme.surface }]}
            accessible
            accessibilityLabel={`${Math.round(match.score * 100)}% match`}>
            <Icon name="check-circle" size={14} color={sure ? 'onPrimary' : 'textSecondary'} />
            <CountUp
              key={match.scientificName}
              value={Math.round(match.score * 100)}
              format={(n) => `${Math.round(n)}% MATCH`}
              duration={800}
              delay={250}
              type="label"
              themeColor={sure ? 'onPrimary' : 'textSecondary'}
            />
          </View>
          {note?.is_ph_endemic ? (
            <Badge label="PH endemic" tone="warning" icon="check-decagram" />
          ) : null}
        </View>

        <View style={styles.names}>
          <ThemedText type="display" themeColor="textHeading">
            {name}
          </ThemedText>
          <ThemedText themeColor="success" style={[scientificStyle, styles.scientific]}>
            {match.scientificName}
          </ThemedText>
          {subtitle ? (
            <ThemedText type="small" themeColor="textMuted">
              {subtitle}
            </ThemedText>
          ) : null}
        </View>

        {actions}

        {match.score < UNSURE_SCORE ? (
          <Notice icon="help-circle-outline" title="Not a sure match">
            Try another photo that fills the frame with one flower or leaf.
          </Notice>
        ) : null}

        {facts.length > 0 ? (
          <View style={styles.facts}>
            {facts.map(([icon, label, value]) => (
              <View
                key={label}
                style={[
                  styles.fact,
                  { backgroundColor: theme.background, borderColor: theme.border },
                ]}>
                <View style={styles.factLabel}>
                  <Icon name={icon} size={15} color="success" />
                  <ThemedText type="label" themeColor="textMuted">
                    {label.toUpperCase()}
                  </ThemedText>
                </View>
                <ThemedText type="smallStrong" themeColor="textHeading">
                  {value}
                </ThemedText>
              </View>
            ))}
          </View>
        ) : null}

        {note?.about ? (
          <View style={styles.section}>
            <ThemedText type="headlineSm" themeColor="textHeading">
              About this plant
            </ThemedText>
            <ThemedText>{note.about}</ThemedText>
          </View>
        ) : null}

        <Notice icon="shield-outline" tone="warning" title="Leave it on the trail">
          Take photos, not plants. Many Philippine mountains are protected areas where picking
          plants is not allowed.
        </Notice>

        {others.length > 0 ? (
          <View style={styles.section}>
            <ThemedText type="headlineSm" themeColor="textHeading">
              Not quite right? Other matches
            </ThemedText>
            {others.map((other, i) => (
              <Pressable
                key={other.scientificName}
                disabled={!onPickOther}
                accessibilityRole={onPickOther ? 'button' : undefined}
                accessibilityHint={onPickOther ? 'Makes this the match' : undefined}
                onPress={() => onPickOther?.(i)}
                style={({ pressed }) => pressed && styles.pressed}>
                <Card style={styles.otherRow}>
                  <IconTile name="leaf" size={44} background="primarySoft" color="primary" />
                  <View style={styles.flex}>
                    <ThemedText type="smallStrong" themeColor="textHeading" numberOfLines={1}>
                      {other.commonName ?? other.scientificName}
                    </ThemedText>
                    <ThemedText type="small" themeColor="success" style={scientificStyle}>
                      {other.scientificName}
                    </ThemedText>
                  </View>
                  <ThemedText type="smallStrong" themeColor="textMuted">
                    {Math.round(other.score * 100)}%
                  </ThemedText>
                </Card>
              </Pressable>
            ))}
          </View>
        ) : null}

        {footer}

        <ThemedText type="small" themeColor="textMuted" style={styles.credit}>
          Identified with Pl@ntNet
        </ThemedText>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { width: '100%', backgroundColor: '#14261D' },
  topScrim: { position: 'absolute', top: 0, left: 0, right: 0 },
  placeChip: {
    position: 'absolute',
    left: Spacing.three,
    bottom: Spacing.five + Spacing.two,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '90%',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  onPhoto: { color: '#FFFFFF', flexShrink: 1 },
  sheet: {
    marginTop: -Spacing.four,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingHorizontal: Spacing.three + 4,
    paddingTop: Spacing.two + 4,
    gap: Spacing.three + 4,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  match: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  names: { gap: 2, marginTop: -Spacing.two },
  scientific: { fontSize: 18, lineHeight: 24 },
  facts: { flexDirection: 'row', gap: Spacing.two },
  fact: {
    flex: 1,
    gap: 4,
    padding: 10,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  factLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  section: { gap: Spacing.two + 2 },
  otherRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three - 4, padding: 10 },
  pressed: { opacity: 0.8 },
  credit: { textAlign: 'center' },
});
