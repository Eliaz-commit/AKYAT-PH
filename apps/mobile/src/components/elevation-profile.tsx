import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

import { ThemedText } from '@/components/themed-text';
import { Badge, Card, Icon } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ProfilePoint = { km: number; m: number };

type Waypoint = {
  id: string;
  kind: string;
  name: string;
  elevation_m: number | null;
  km_from_start: number | null;
};

/** Waypoint kinds that get a label on the chart and a leg in the footer. */
const MAJOR = new Set(['jump_off', 'ranger_station', 'camp', 'summit']);

const CHART_HEIGHT = 156;
const PAD_TOP = 38; // room for the labels above the highest markers
const PAD_BOTTOM = 10;
const PAD_SIDE = 8;
const LABEL_WIDTH = 120;
const LABEL_HEIGHT = 30;

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

/** A trail's stored profile, keeping only well-formed points in distance order. */
export function parseProfile(value: unknown): ProfilePoint[] {
  if (!Array.isArray(value)) return [];
  const points = value
    .filter(
      (p): p is ProfilePoint =>
        !!p && typeof p === 'object' && Number.isFinite(p.km) && Number.isFinite(p.m),
    )
    .sort((a, b) => a.km - b.km);
  return points.length >= 2 ? points : [];
}

/** Distance from jump-off to summit and the total climbing along the way. */
export function profileStats(points: ProfilePoint[]) {
  let gain = 0;
  for (let i = 1; i < points.length; i++) gain += Math.max(0, points[i].m - points[i - 1].m);
  return { km: points.at(-1)?.km ?? 0, gain: Math.round(gain) };
}

export function km(value: number) {
  return `${value.toFixed(1)} km`;
}

function meters(value: number) {
  return `${Math.round(value).toLocaleString('en-PH')} m`;
}

function shortName(w: Pick<Waypoint, 'kind' | 'name'>) {
  if (w.kind === 'summit') return 'Summit';
  if (w.kind === 'ranger_station') return 'Ranger station';
  const inner = w.name.match(/\(([^)]+)\)/);
  return inner ? inner[1] : w.name.split(',')[0];
}

/**
 * The climb from jump-off to summit, with the trail's camps and stops along it. Pass
 * `drawn` to have the line climb from the jump-off to the summit when it turns true (as
 * the chart scrolls into view), then the fill and the stops fade in under it.
 */
export function ElevationProfile({
  points,
  waypoints,
  drawn,
}: {
  points: ProfilePoint[];
  waypoints: Waypoint[];
  drawn?: boolean;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const { km: total, gain } = profileStats(points);
  const reduce = useReducedMotion();
  const progress = useSharedValue(reduce || drawn === undefined ? 1 : 0);
  useEffect(() => {
    if (drawn && !reduce) {
      progress.set(withTiming(1, { duration: 1200, easing: Easing.inOut(Easing.cubic) }));
    }
  }, [drawn, reduce, progress]);

  const heights = points.map((p) => p.m);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const floor = low - Math.max(high - low, 100) * 0.15;
  const x = (at: number) => PAD_SIDE + (at / total) * (width - 2 * PAD_SIDE);
  const y = (m: number) =>
    PAD_TOP + (1 - (m - floor) / (high - floor)) * (CHART_HEIGHT - PAD_TOP - PAD_BOTTOM);
  const heightAt = (at: number) => {
    const i = points.findIndex((p) => p.km >= at);
    if (i <= 0) return points[Math.max(i, 0)].m;
    const a = points[i - 1];
    const b = points[i];
    return a.m + ((at - a.km) / (b.km - a.km || 1)) * (b.m - a.m);
  };

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.km)} ${y(p.m)}`).join(' ');
  const area = `${line} L${x(total)} ${CHART_HEIGHT} L${x(0)} ${CHART_HEIGHT} Z`;
  // The line's length on screen, so the dash that draws it is exactly as long.
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(
      x(points[i].km) - x(points[i - 1].km),
      y(points[i].m) - y(points[i - 1].m),
    );
  }
  const lineProps = useAnimatedProps(() => ({
    strokeDashoffset: length * (1 - progress.get()),
  }));
  const fadeProps = useAnimatedProps(() => ({
    opacity: interpolate(progress.get(), [0.6, 1], [0, 1], Extrapolation.CLAMP),
  }));
  const labelsFade = useAnimatedStyle(() => ({
    opacity: interpolate(progress.get(), [0.7, 1], [0, 1], Extrapolation.CLAMP),
  }));

  const stops = waypoints
    .filter((w) => w.km_from_start !== null)
    .map((w) => {
      const at = Math.min(w.km_from_start!, total);
      return { ...w, at, m: w.elevation_m ?? heightAt(at), cx: x(at), cy: y(heightAt(at)) };
    })
    .sort((a, b) => a.at - b.at);
  const majors = stops.filter((s) => MAJOR.has(s.kind));

  // Label the summit and the start first, then any camp that has room. A label clears the
  // line across its whole width: above it, else below; centered on its stop, else beside it.
  type Align = 'left' | 'center' | 'right';
  const labels: { stop: (typeof stops)[number]; left: number; top: number; align: Align }[] = [];
  const order = [...majors].sort((a, b) => rank(b, total) - rank(a, total));
  for (const stop of order) {
    const end = stop.kind === 'summit';
    const start = stop === majors[0] && stop.at < total * 0.1;
    const spots: { left: number; align: Align }[] = end
      ? [{ left: width - LABEL_WIDTH, align: 'right' }]
      : start
        ? [{ left: 0, align: 'left' }]
        : [
            { left: stop.cx - LABEL_WIDTH / 2, align: 'center' },
            { left: stop.cx - LABEL_WIDTH - 6, align: 'right' },
            { left: stop.cx + 6, align: 'left' },
          ];
    const placed = spots
      .filter(({ left }) => left >= 0 && left + LABEL_WIDTH <= width)
      .flatMap(({ left, align }) => {
        const under = points
          .map((p) => ({ px: x(p.km), py: y(p.m) }))
          .filter(({ px }) => px >= left - 4 && px <= left + LABEL_WIDTH + 4)
          .map(({ py }) => py)
          .concat(stop.cy);
        const above = Math.min(...under) - LABEL_HEIGHT - 4;
        const below = Math.max(...under) + 6;
        return (end || start ? [above] : [above, below]).map((top) => ({ left, top, align }));
      })
      .find(
        ({ left, top }) =>
          top >= 0 &&
          top + LABEL_HEIGHT <= CHART_HEIGHT &&
          !labels.some(
            (l) =>
              Math.abs(l.left - left) < LABEL_WIDTH + 4 && Math.abs(l.top - top) < LABEL_HEIGHT + 2,
          ),
      );
    if (placed) labels.push({ stop, ...placed });
  }

  // Legs between the labelled kinds of stop, from the jump-off when the list starts later.
  const legStops: { kind: string; name: string; at: number }[] =
    (majors[0]?.at ?? 0) > 0.05
      ? [{ kind: 'jump_off', name: 'Jump-off', at: 0 }, ...majors]
      : majors;
  const legs = legStops.slice(1).map((b, i) => {
    const a = legStops[i];
    return { from: shortName(a), to: shortName(b), km: b.at - a.at };
  });

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <View style={styles.row}>
          <Icon name="chart-areaspline" size={22} color="primary" />
          <ThemedText type="headlineSm" themeColor="textHeading">
            Elevation profile
          </ThemedText>
        </View>
        <Badge label={`${km(total)} to summit`} tone="success" />
      </View>

      <View
        style={styles.chart}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`Elevation profile: ${km(total)} from ${meters(points[0].m)} to ${meters(
          points.at(-1)!.m,
        )}, ${meters(gain)} of climbing.`}>
        {width ? (
          <>
            <Svg width={width} height={CHART_HEIGHT}>
              <Defs>
                <LinearGradient id="elevation-fill" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={theme.primary} stopOpacity={0.3} />
                  <Stop offset="1" stopColor={theme.primary} stopOpacity={0.02} />
                </LinearGradient>
              </Defs>
              <AnimatedPath d={area} fill="url(#elevation-fill)" animatedProps={fadeProps} />
              <AnimatedPath
                d={line}
                fill="none"
                stroke={theme.primary}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={[length, length]}
                animatedProps={lineProps}
              />
              <AnimatedG animatedProps={fadeProps}>
                {stops.map((s) =>
                  s.kind === 'summit' ? (
                    <Circle
                      key={s.id}
                      cx={s.cx}
                      cy={s.cy}
                      r={5.5}
                      fill={theme.accentBright}
                      stroke={theme.card}
                      strokeWidth={2}
                    />
                  ) : (
                    <Circle
                      key={s.id}
                      cx={s.cx}
                      cy={s.cy}
                      r={MAJOR.has(s.kind) ? 4.5 : 3}
                      fill={theme.card}
                      stroke={theme.primary}
                      strokeWidth={MAJOR.has(s.kind) ? 2.5 : 2}
                    />
                  ),
                )}
              </AnimatedG>
            </Svg>
            <Animated.View style={[StyleSheet.absoluteFill, labelsFade]} pointerEvents="none">
              {labels.map(({ stop, left, top, align }) => {
                const summit = stop.kind === 'summit';
                return (
                  <View key={stop.id} style={[styles.label, { left, top }]} pointerEvents="none">
                    <ThemedText
                      type="label"
                      themeColor={summit ? 'accent' : 'textSecondary'}
                      numberOfLines={1}
                      style={{ textAlign: align }}>
                      {summit ? '▲ Summit' : shortName(stop)}
                    </ThemedText>
                    <ThemedText
                      type="label"
                      themeColor={summit ? 'accent' : 'primary'}
                      style={{ textAlign: align }}>
                      {summit
                        ? `${Math.round(stop.m).toLocaleString('en-PH')} MASL`
                        : meters(stop.m)}
                    </ThemedText>
                  </View>
                );
              })}
            </Animated.View>
          </>
        ) : null}
      </View>

      {legs.length > 1 ? (
        <View style={[styles.legs, { backgroundColor: theme.surfaceLow }]}>
          {legs.map((leg, i) => (
            <View key={`${leg.from}-${leg.to}`} style={styles.leg}>
              <ThemedText
                type="small"
                themeColor="textSecondary"
                numberOfLines={2}
                style={styles.center}>
                {leg.from} → {leg.to}
              </ThemedText>
              <ThemedText
                type="smallStrong"
                themeColor={i === legs.length - 1 ? 'accent' : 'textHeading'}
                style={styles.center}>
                {km(leg.km)}
              </ThemedText>
            </View>
          ))}
        </View>
      ) : null}

      <ThemedText type="small" themeColor="textMuted" style={styles.credit}>
        Route © OpenStreetMap contributors · heights from Copernicus DEM
      </ThemedText>
    </Card>
  );
}

/** Summit first, then the start, then the stops in between by distance. */
function rank(stop: { kind: string; at: number }, total: number) {
  if (stop.kind === 'summit') return 3;
  if (stop.at < total * 0.1) return 2;
  return 1 - stop.at / total;
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three - 4 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  chart: { height: CHART_HEIGHT, width: '100%' },
  label: { position: 'absolute', width: LABEL_WIDTH },
  legs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderRadius: Radius.md,
    padding: Spacing.two + 2,
    rowGap: Spacing.two,
  },
  leg: { flexBasis: '30%', flexGrow: 1, alignItems: 'center', gap: 2 },
  center: { textAlign: 'center' },
  credit: { fontSize: 11, lineHeight: 15 },
});
