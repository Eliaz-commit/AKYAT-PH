// The climb from jump-off to summit. A simpler cousin of the mobile chart in
// apps/mobile/src/components/elevation-profile.tsx: markers sit on the line and their
// names go in a row underneath, so labels never collide with the line.

export type ProfilePoint = { km: number; m: number };

export type ProfileStop = {
  kind: string;
  name: string;
  elevation_m: number | null;
  km_from_start: number | null;
};

/** Waypoint kinds that get a marker and a label. */
const MAJOR = new Set(["jump_off", "ranger_station", "camp", "summit"]);

const W = 600;
const H = 150;
const PAD = 10;

/** A trail's stored profile, keeping only well-formed points in distance order. */
export function parseProfile(value: unknown): ProfilePoint[] {
  if (!Array.isArray(value)) return [];
  const points = value
    .filter(
      (p): p is ProfilePoint =>
        !!p && typeof p === "object" && Number.isFinite(p.km) && Number.isFinite(p.m),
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

function shortName(stop: ProfileStop) {
  if (stop.kind === "summit") return "Summit";
  if (stop.kind === "ranger_station") return "Ranger station";
  const inner = stop.name.match(/\(([^)]+)\)/);
  return inner ? inner[1] : stop.name.split(",")[0];
}

export function ElevationProfile({
  points,
  stops,
}: {
  points: ProfilePoint[];
  stops: ProfileStop[];
}) {
  const { km: total, gain } = profileStats(points);
  const heights = points.map((p) => p.m);
  const low = Math.min(...heights);
  const high = Math.max(...heights);
  const floor = low - Math.max(high - low, 100) * 0.15;
  const x = (at: number) => PAD + (at / total) * (W - 2 * PAD);
  const y = (m: number) => PAD + (1 - (m - floor) / (high - floor)) * (H - 2 * PAD);
  const heightAt = (at: number) => {
    const i = points.findIndex((p) => p.km >= at);
    if (i <= 0) return points[Math.max(i, 0)].m;
    const a = points[i - 1];
    const b = points[i];
    return a.m + ((at - a.km) / (b.km - a.km || 1)) * (b.m - a.m);
  };

  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.km)} ${y(p.m)}`).join(" ");
  const area = `${line} L${x(total)} ${H} L${x(0)} ${H} Z`;
  const majors = stops
    .filter((s) => s.km_from_start !== null && MAJOR.has(s.kind))
    .map((s) => {
      const at = Math.min(s.km_from_start!, total);
      return { ...s, at, m: s.elevation_m ?? heightAt(at), lineM: heightAt(at) };
    })
    .sort((a, b) => a.at - b.at);

  return (
    <figure className="rounded-card border border-line bg-surface p-4">
      <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="font-headline font-semibold text-ink">Elevation profile</span>
        <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold text-primary">
          +{gain.toLocaleString("en-PH")} m gain · {total.toFixed(1)} km to summit
        </span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-36 w-full"
        preserveAspectRatio="none"
        role="img"
        aria-label={`Climbs from ${Math.round(low).toLocaleString("en-PH")} m to ${Math.round(high).toLocaleString("en-PH")} m over ${total.toFixed(1)} km`}
      >
        <defs>
          <linearGradient id="profile-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" style={{ stopColor: "var(--color-primary)", stopOpacity: 0.22 }} />
            <stop offset="100%" style={{ stopColor: "var(--color-primary)", stopOpacity: 0.02 }} />
          </linearGradient>
        </defs>
        <path d={area} fill="url(#profile-fill)" />
        <path
          d={line}
          fill="none"
          className="stroke-primary"
          strokeWidth={2.5}
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </svg>
      {/* Markers are HTML so they stay round when the SVG stretches. */}
      <div className="relative -mt-36 h-36" aria-hidden>
        {majors.map((s) => (
          <span
            key={`${s.kind}-${s.at}`}
            className={`absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white ${
              s.kind === "summit" ? "border-terracotta bg-terracotta" : "border-primary"
            }`}
            style={{ left: `${(x(s.at) / W) * 100}%`, top: `${(y(s.lineM) / H) * 100}%` }}
          />
        ))}
      </div>
      {majors.length > 0 && (
        // Equal columns that always fit: names wrap instead of running off the edge. The
        // first label hugs the left, the last the right, the rest sit centered.
        <ol
          className="mt-3 grid gap-2 text-xs"
          style={{ gridTemplateColumns: `repeat(${majors.length}, minmax(0, 1fr))` }}
        >
          {majors.map((s) => (
            <li
              key={`${s.kind}-${s.at}`}
              className="min-w-0 text-center first:text-left last:text-right"
            >
              <p
                className={`leading-tight font-semibold ${s.kind === "summit" ? "text-terracotta" : "text-ink"}`}
              >
                {shortName(s)}
              </p>
              <p className="mt-0.5 text-muted">{Math.round(s.m).toLocaleString("en-PH")} m</p>
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}
