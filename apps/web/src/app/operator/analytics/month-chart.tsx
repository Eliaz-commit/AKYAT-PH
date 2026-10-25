import { peso, plural } from "@/lib/format";

export type MonthBar = {
  /** YYYY-MM */
  key: string;
  label: string;
  /** Shown under January and the first bar, so the axis says which year. */
  year: string | null;
  value: number;
  hikers: number;
  trips: number;
};

// One series, so one color and no legend: the title says what's plotted. A green from the
// brand family that passes the chart palette checks (the forest primary reads gray as a
// fill); the hovered or focused column darkens to the primary.
const BAR = "bg-[#2f855a]";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function monthName(key: string): string {
  const [year, month] = key.split("-").map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** ₱0, ₱800, ₱12K, ₱1.5M for axis ticks. */
function compactPeso(value: number): string {
  if (value >= 1_000_000) return `₱${+(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `₱${+(value / 1_000).toFixed(1)}K`;
  return `₱${value}`;
}

/** A tick step of 1, 2, or 5 × 10^n, about a quarter of the largest value. */
function scale(max: number): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1000, ticks: [0, 500, 1000] };
  const rough = max / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((f) => f * magnitude).find((s) => s >= rough)!;
  const count = Math.max(1, Math.ceil(max / step));
  return { top: count * step, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) };
}

/**
 * Bookings value per month as columns, with a hover and focus readout on each column and
 * the same numbers in a table underneath.
 */
export function MonthChart({ bars }: { bars: MonthBar[] }) {
  const { top, ticks } = scale(Math.max(...bars.map((b) => b.value)));
  const peak = bars.reduce((best, b) => (b.value > best.value ? b : best), bars[0]);
  const pct = (value: number) => (value / top) * 100;

  return (
    <figure className="flex flex-col gap-3">
      <figcaption className="sr-only">
        Bookings value by the month trips start. Each column can be focused to read its value; the
        table below lists every month.
      </figcaption>
      <div className="flex">
        {/* Y axis */}
        <div className="relative h-52 w-14 shrink-0" aria-hidden>
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-2 translate-y-1/2 text-[11px] text-muted tabular-nums"
              style={{ bottom: `${pct(t)}%` }}
            >
              {compactPeso(t)}
            </span>
          ))}
        </div>
        {/* Plot */}
        <div className="relative h-52 min-w-0 flex-1">
          {ticks.map((t) => (
            <div
              key={t}
              className="absolute inset-x-0 border-t border-line"
              style={{ bottom: `${pct(t)}%` }}
              aria-hidden
            />
          ))}
          <ol className="absolute inset-0 flex items-end">
            {bars.map((b, i) => (
              <li
                key={b.key}
                tabIndex={0}
                aria-label={`${monthName(b.key)}: ${peso(b.value)} from ${plural(b.hikers, "hiker")} on ${plural(b.trips, "trip")}`}
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center px-px outline-none"
              >
                <span
                  className={`block w-full max-w-6 rounded-t-[4px] transition-colors ${BAR} group-hover:bg-primary group-focus-visible:bg-primary`}
                  style={{ height: `${pct(b.value)}%` }}
                />
                {b === peak && b.value > 0 && (
                  <span
                    className="pointer-events-none absolute text-[11px] font-semibold whitespace-nowrap text-body tabular-nums transition-opacity group-hover:opacity-0 group-focus-visible:opacity-0"
                    style={{ bottom: `calc(${pct(b.value)}% + 4px)` }}
                    aria-hidden
                  >
                    {compactPeso(b.value)}
                  </span>
                )}
                {/* The readout repeats the column's label for sighted readers. */}
                <span
                  // Columns near the edges open their readout inward, so it stays on the card.
                  className={`pointer-events-none absolute z-10 rounded-lg border border-line bg-surface-elevated px-3 py-2 text-left whitespace-nowrap opacity-0 shadow-raised transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 ${
                    i < 2
                      ? "left-0"
                      : i >= bars.length - 2
                        ? "right-0"
                        : "left-1/2 -translate-x-1/2"
                  }`}
                  style={{ bottom: `calc(${pct(b.value)}% + 8px)` }}
                  aria-hidden
                >
                  <span className="block font-semibold text-ink tabular-nums">{peso(b.value)}</span>
                  <span className="block text-xs text-muted">
                    {monthName(b.key)} · {plural(b.hikers, "hiker")} · {plural(b.trips, "trip")}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      {/* X axis */}
      <div className="flex pl-14" aria-hidden>
        {bars.map((b) => (
          <span
            key={b.key}
            className="min-w-0 flex-1 text-center text-[11px] leading-tight text-muted"
          >
            {b.label}
            {b.year && <span className="block">{b.year}</span>}
          </span>
        ))}
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold text-primary">Show as a table</summary>
        <table className="mt-2 w-full max-w-md text-left">
          <thead>
            <tr className="border-b border-line text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              <th className="py-2 font-bold">Month</th>
              <th className="py-2 text-right font-bold">Value</th>
              <th className="py-2 text-right font-bold">Hikers</th>
              <th className="py-2 text-right font-bold">Trips</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {bars.map((b) => (
              <tr key={b.key} className="border-b border-line last:border-0">
                <td className="py-1.5">{monthName(b.key)}</td>
                <td className="py-1.5 text-right">{peso(b.value)}</td>
                <td className="py-1.5 text-right">{b.hikers}</td>
                <td className="py-1.5 text-right">{b.trips}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
