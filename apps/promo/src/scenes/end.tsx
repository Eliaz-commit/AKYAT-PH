import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

import { color, font } from '../brand';
import { Topo } from '../components/backdrop';
import { LogoMark, Wordmark } from '../components/logo';
import { pop, usePop } from '../components/motion';

const RIDGES = [
  { fill: color.primaryHover, d: 'M0 1500 L180 1380 L320 1460 L520 1300 L700 1430 L860 1340 L1080 1460 L1080 1920 L0 1920Z' },
  { fill: color.primaryActive, d: 'M0 1620 L220 1480 L400 1590 L600 1450 L800 1580 L960 1500 L1080 1560 L1080 1920 L0 1920Z' },
  { fill: color.forestDeep, d: 'M0 1740 L160 1660 L380 1750 L560 1640 L760 1760 L940 1680 L1080 1730 L1080 1920 L0 1920Z' },
];

/** 27–30s. Logo and "Book your next climb". */
export function End() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const mark = usePop(2, { damping: 11, stiffness: 150 });
  const word = usePop(9, { damping: 14 });
  const line = usePop(18, { damping: 14 });

  return (
    <AbsoluteFill style={{ background: color.primary }}>
      <Topo stroke={color.primaryHover} opacity={0.5} />
      <svg width={1080} height={1920} viewBox="0 0 1080 1920" style={{ position: 'absolute', inset: 0 }}>
        {RIDGES.map((r, i) => (
          <path
            key={i}
            d={r.d}
            fill={r.fill}
            style={{ transform: `translateY(${(1 - pop(frame, fps, i * 4, { damping: 18 })) * 420}px)` }}
          />
        ))}
      </svg>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingBottom: 260, gap: 44 }}>
        <div style={{ transform: `scale(${0.4 + 0.6 * mark}) rotate(${(1 - mark) * -14}deg)`, opacity: Math.min(1, mark * 2) }}>
          <LogoMark size={230} />
        </div>
        <div style={{ opacity: Math.min(1, word * 1.5), transform: `translateY(${(1 - word) * 50}px)` }}>
          <Wordmark size={168} />
        </div>
        <div
          style={{
            opacity: Math.min(1, line * 1.5),
            transform: `translateY(${(1 - line) * 40}px)`,
            fontFamily: font.headline,
            fontWeight: 700,
            fontSize: 64,
            letterSpacing: '-0.02em',
            color: color.primarySoft,
          }}>
          Book your next climb
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
