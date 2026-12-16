import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AnimatedPressable, usePressFeedback } from '@/components/motion';
import { ThemedText } from '@/components/themed-text';
import { Radius, Shadow, Spacing, Type, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatDate } from '@/lib/format';

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export function Icon({
  name,
  size = 18,
  color = 'text',
}: {
  name: IconName;
  size?: number;
  color?: ThemeColor;
}) {
  const theme = useTheme();
  return <MaterialCommunityIcons name={name} size={size} color={theme[color]} />;
}

type ButtonProps = {
  label: string;
  onPress: () => void;
  /** primary: forest green. accent: terracotta, for booking and paying. */
  variant?: 'primary' | 'accent' | 'outline' | 'danger' | 'link';
  size?: 'md' | 'sm';
  icon?: IconName;
  iconRight?: IconName;
  disabled?: boolean;
  busy?: boolean;
  style?: StyleProp<ViewStyle>;
};

const BUTTON_COLORS = {
  primary: { background: 'primary', text: 'onPrimary', border: null },
  accent: { background: 'accent', text: 'onPrimary', border: null },
  outline: { background: 'card', text: 'text', border: 'borderStrong' },
  danger: { background: 'card', text: 'accent', border: 'accent' },
  link: { background: null, text: 'primary', border: null },
} as const satisfies Record<
  string,
  { background: ThemeColor | null; text: ThemeColor; border: ThemeColor | null }
>;

export function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  disabled,
  busy,
  style,
}: ButtonProps) {
  const theme = useTheme();
  const press = usePressFeedback();
  const palette = BUTTON_COLORS[variant];
  const small = size === 'sm';
  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      hitSlop={small ? 5 : undefined}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={[
        styles.button,
        small && styles.buttonSmall,
        palette.background && { backgroundColor: theme[palette.background] },
        palette.border && { borderWidth: 1.5, borderColor: theme[palette.border] },
        busy && styles.pressed,
        disabled && styles.disabled,
        style,
        press.style,
      ]}>
      {busy ? (
        <ActivityIndicator color={theme[palette.text]} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={small ? 16 : 20} color={palette.text} /> : null}
          <ThemedText
            type={small ? 'smallStrong' : 'bodyStrong'}
            themeColor={palette.text}
            style={!small && styles.buttonLabel}>
            {label}
          </ThemedText>
          {iconRight ? <Icon name={iconRight} size={small ? 16 : 20} color={palette.text} /> : null}
        </>
      )}
    </AnimatedPressable>
  );
}

export function Card({
  children,
  style,
  tone = 'card',
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: ThemeColor;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme[tone],
          borderColor: tone === 'card' ? theme.border : 'transparent',
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export type BadgeTone = 'success' | 'warning' | 'danger' | 'accent' | 'neutral' | 'dark';

const BADGE_COLORS: Record<BadgeTone, [ThemeColor, ThemeColor]> = {
  success: ['primarySoft', 'onPrimarySoft'],
  warning: ['warmBackground', 'warmText'],
  danger: ['dangerBackground', 'onDangerBackground'],
  accent: ['accentBright', 'onPrimary'],
  neutral: ['surface', 'textSecondary'],
  dark: ['primary', 'onPrimary'],
};

/** Pill-shaped status tag, in sentence case. */
export function Badge({
  label,
  tone = 'neutral',
  icon,
  dot,
}: {
  label: string;
  tone?: BadgeTone;
  icon?: IconName;
  /** A colored dot before the label, e.g. a difficulty band. */
  dot?: string;
}) {
  const theme = useTheme();
  const [background, text] = BADGE_COLORS[tone];
  return (
    <View style={[styles.badge, { backgroundColor: theme[background] }]}>
      {dot ? <View style={[styles.badgeDot, { backgroundColor: dot }]} /> : null}
      {icon ? <Icon name={icon} size={13} color={text} /> : null}
      <ThemedText type="smallStrong" themeColor={text} style={{ fontSize: 12 }}>
        {label}
      </ThemedText>
    </View>
  );
}

export function SectionTitle({
  children,
  icon,
  right,
}: {
  children: string;
  icon?: IconName;
  right?: ReactNode;
}) {
  return (
    <View style={styles.sectionTitle}>
      <View style={styles.sectionLeft}>
        {icon ? <Icon name={icon} size={22} color="textHeading" /> : null}
        <ThemedText type="headline" themeColor="textHeading" style={styles.flexShrink}>
          {children}
        </ThemedText>
      </View>
      {right}
    </View>
  );
}

/** A rounded square holding an icon, used to anchor cards and notices. */
export function IconTile({
  name,
  background = 'primary',
  color = 'onPrimary',
  size = 40,
}: {
  name: IconName;
  background?: ThemeColor;
  color?: ThemeColor;
  size?: number;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.tile,
        { width: size, height: size, borderRadius: size * 0.3, backgroundColor: theme[background] },
      ]}>
      <Icon name={name} size={size * 0.55} color={color} />
    </View>
  );
}

/** Circle with someone's initials. */
export function Avatar({
  name,
  size = 44,
  tone = 'primary',
}: {
  name: string;
  size?: number;
  tone?: 'primary' | 'accent';
}) {
  const theme = useTheme();
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <View
      style={[
        styles.tile,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: theme[tone === 'primary' ? 'primarySoft' : 'accentSoft'],
        },
      ]}>
      {initials ? (
        <ThemedText
          type="smallStrong"
          themeColor={tone === 'primary' ? 'onPrimarySoft' : 'onAccentSoft'}
          style={{ fontSize: size * 0.36, lineHeight: size * 0.44 }}>
          {initials}
        </ThemedText>
      ) : (
        <Icon name="account" size={size * 0.55} color="onPrimarySoft" />
      )}
    </View>
  );
}

/** Shaded notice with an icon: advisories, requirements, and next steps. */
export function Notice({
  icon,
  title,
  children,
  tone = 'info',
}: {
  icon: IconName;
  title?: string;
  children: ReactNode;
  tone?: 'info' | 'warning' | 'danger';
}) {
  const palette = {
    info: { background: 'surfaceHigh', tile: 'primary', text: 'textHeading' },
    warning: { background: 'warmBackground', tile: 'warm', text: 'warmText' },
    danger: { background: 'dangerBackground', tile: 'danger', text: 'onDangerBackground' },
  } as const satisfies Record<string, Record<string, ThemeColor>>;
  const colors = palette[tone];
  return (
    <Card tone={colors.background} style={styles.notice}>
      <IconTile name={icon} background={colors.tile} size={40} />
      <View style={styles.noticeBody}>
        {title ? (
          <ThemedText type="bodyStrong" themeColor={colors.text}>
            {title}
          </ThemedText>
        ) : null}
        {typeof children === 'string' ? (
          <ThemedText type="small" themeColor={tone === 'info' ? 'textSecondary' : colors.text}>
            {children}
          </ThemedText>
        ) : (
          children
        )}
      </View>
    </Card>
  );
}

export function Field({
  label,
  error,
  style,
  ...input
}: TextInputProps & { label: string; error?: string | null }) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <ThemedText type="smallStrong" themeColor="textSecondary">
        {label}
      </ThemedText>
      <TextInput
        placeholderTextColor={theme.textMuted}
        accessibilityLabel={label}
        accessibilityHint={error ?? undefined}
        {...input}
        onFocus={(e) => {
          setFocused(true);
          input.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          input.onBlur?.(e);
        }}
        style={[
          styles.input,
          {
            borderColor: error ? theme.danger : focused ? theme.primary : theme.inputBorder,
            color: theme.text,
            backgroundColor: theme.card,
          },
          focused && styles.inputFocused,
          style,
        ]}
      />
      {error ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** A YYYY-MM-DD date: the native date picker on phones, typed on the web (no picker there). */
export function DateField({
  label,
  value,
  onChange,
  error,
  minimumDate,
  maximumDate,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  minimumDate?: Date;
  maximumDate?: Date;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  if (Platform.OS === 'web') {
    return (
      <Field
        label={label}
        placeholder="YYYY-MM-DD"
        value={value}
        onChangeText={onChange}
        error={error}
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
    );
  }
  // Local midnight, so the picker opens on the stored day in any time zone.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00`)
    : new Date(2000, 0, 1);
  const pick = (d: Date) =>
    onChange(
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    );
  const show = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: date,
        mode: 'date',
        minimumDate,
        maximumDate,
        onValueChange: (_, d) => pick(d),
      });
    } else setOpen((o) => !o);
  };
  return (
    <View style={styles.field}>
      <ThemedText type="smallStrong" themeColor="textSecondary">
        {label}
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value ? formatDate(value) : 'not set'}`}
        accessibilityHint={error ?? 'Opens a date picker'}
        onPress={show}
        style={[
          styles.dateInput,
          {
            borderColor: error ? theme.danger : open ? theme.primary : theme.inputBorder,
            backgroundColor: theme.card,
          },
        ]}>
        <ThemedText themeColor={value ? 'text' : 'textMuted'}>
          {value ? formatDate(value) : 'Choose a date'}
        </ThemedText>
        <Icon name="calendar-month-outline" size={20} color="textMuted" />
      </Pressable>
      {open ? (
        <DateTimePicker
          value={date}
          mode="date"
          display="spinner"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onValueChange={(_, d) => pick(d)}
        />
      ) : null}
      {error ? (
        <ThemedText type="smallStrong" themeColor="danger" accessibilityLiveRegion="polite">
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

/** A list or screen that failed to load, with a button to try again. */
export function LoadError({ children, onRetry }: { children: string; onRetry: () => void }) {
  return (
    <View style={styles.loadError}>
      <ThemedText themeColor="textSecondary">{children}</ThemedText>
      <Button label="Try again" icon="refresh" variant="outline" size="sm" onPress={onRetry} />
    </View>
  );
}

export function Checkbox({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={styles.checkboxRow}>
      <View
        style={[
          styles.checkbox,
          { borderColor: checked ? theme.primary : theme.inputBorder },
          checked && { backgroundColor: theme.primary },
        ]}>
        {checked ? <Icon name="check-bold" size={14} color="onPrimary" /> : null}
      </View>
      <View style={styles.flex}>{children}</View>
    </Pressable>
  );
}

/** − 2 + control. */
export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
}) {
  const theme = useTheme();
  return (
    <View style={styles.stepper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Fewer ${label}`}
        disabled={value <= min}
        hitSlop={4}
        onPress={() => onChange(value - 1)}
        style={({ pressed }) => [
          styles.stepperButton,
          { borderColor: theme.borderStrong, backgroundColor: theme.card },
          (pressed || value <= min) && styles.pressed,
          value <= min && styles.disabled,
        ]}>
        <Icon name="minus" size={20} />
      </Pressable>
      <ThemedText
        type="headline"
        style={styles.stepperValue}
        accessibilityLiveRegion="polite"
        accessibilityLabel={`${value} ${label}`}>
        {value}
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`More ${label}`}
        disabled={value >= max}
        hitSlop={4}
        onPress={() => onChange(value + 1)}
        style={({ pressed }) => [
          styles.stepperButton,
          { borderColor: theme.primary, backgroundColor: theme.primary },
          pressed && styles.pressed,
          value >= max && styles.disabled,
        ]}>
        <Icon name="plus" size={20} color="onPrimary" />
      </Pressable>
    </View>
  );
}

/** Action bar pinned to the bottom of a stack screen. */
export function BottomBar({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bottomBar,
        Shadow.raised,
        {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          paddingBottom: Math.max(insets.bottom, Spacing.three),
        },
      ]}>
      <View style={styles.bottomInner}>{children}</View>
    </View>
  );
}

/** The wordmark belongs on Discover. Other tabs lead with the screen title. */
export function AppHeader({ screen, right }: { screen: string; right?: ReactNode }) {
  const theme = useTheme();
  return (
    <View style={styles.appHeader}>
      {screen === 'Discover' ? (
        <View style={styles.appHeaderLeft}>
          <Svg width={36} height={32} viewBox="0 0 40 34" aria-hidden>
            <Circle cx={30} cy={8} r={4.2} fill="#ED9B40" />
            <Path
              fill={theme.primary}
              d="M1 30 16.1 4q1.6-3 3.4 0L35 30H22c5-8-9-7-5-15-9 8 6 10-3 15Z M26 21l3-5q1.2-2 2.4 0L40 30h-3z"
            />
          </Svg>
          <ThemedText type="headline" themeColor="primary" style={styles.wordmark}>
            AkyatPH
          </ThemedText>
        </View>
      ) : (
        <ThemedText type="screenTitle" accessibilityRole="header" style={styles.flexShrink}>
          {screen}
        </ThemedText>
      )}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  button: {
    minHeight: 52,
    borderRadius: Radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  buttonSmall: { minHeight: 38, paddingHorizontal: Spacing.three, gap: 6 },
  buttonLabel: { fontSize: 16 },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: Radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeDot: { width: 7, height: 7, borderRadius: 4 },
  sectionTitle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  sectionLeft: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexShrink: 1 },
  tile: { alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  noticeBody: { flex: 1, gap: Spacing.one },
  field: { gap: 6 },
  loadError: { gap: Spacing.two, alignItems: 'flex-start' },
  dateInput: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: Radius.sm,
    paddingHorizontal: 14,
    ...Type.body,
    fontSize: 16,
  },
  inputFocused: { boxShadow: '0 0 0 3px rgba(27, 67, 50, 0.15)' },
  checkboxRow: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  stepperButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperValue: { minWidth: 24, textAlign: 'center' },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: Spacing.three,
    paddingHorizontal: Spacing.three,
    alignItems: 'center',
  },
  bottomInner: {
    width: '100%',
    maxWidth: 800,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  appHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    paddingTop: 10,
    gap: 8,
  },
  appHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  wordmark: { fontFamily: Type.display.fontFamily, letterSpacing: -1 },
});
