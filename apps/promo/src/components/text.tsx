import type { CSSProperties, ReactNode } from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';

import { color, font } from '../brand';
import { Icon, type IconName } from './icon';
import { pop, usePop } from './motion';

/** Words that spring up one after another. "\n" starts a new line. */
export function PopWords({
  text,
  delay = 0,
  stagger = 3,
  accent,
  style,
}: {
  text: string;
  delay?: number;
  stagger?: number;
  /** Words drawn in another color, like ['weekend?']. */
  accent?: { words: string[]; color: string };
  style?: CSSProperties;
}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  let index = 0;
  return (
    <div style={style}>
      {text.split('\n').map((line, row) => (
        <div key={row} style={{ display: 'flex', flexWrap: 'wrap', columnGap: '0.24em' }}>
          {line.split(' ').map((word, i) => {
            const s = pop(frame, fps, delay + index++ * stagger);
            return (
              <span
                key={i}
                style={{
                  display: 'inline-block',
                  opacity: Math.min(1, s * 1.4),
                  transform: `translateY(${(1 - s) * 0.45}em) scale(${0.88 + 0.12 * s})`,
                  transformOrigin: 'bottom left',
                  color: accent?.words.includes(word) ? accent.color : undefined,
                }}>
                {word}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** A rounded label with an icon, popping in at `delay`. */
export function Chip({
  icon,
  children,
  delay = 0,
  background = color.white,
  foreground = color.heading,
  iconColor,
  size = 34,
  style,
}: {
  icon?: IconName;
  children: ReactNode;
  delay?: number;
  background?: string;
  foreground?: string;
  iconColor?: string;
  size?: number;
  style?: CSSProperties;
}) {
  const s = usePop(delay, { damping: 12 });
  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: size * 0.4,
        padding: `${size * 0.42}px ${size * 0.8}px`,
        borderRadius: 999,
        background,
        color: foreground,
        fontFamily: font.body,
        fontWeight: 700,
        fontSize: size,
        lineHeight: 1,
        boxShadow: '0 14px 36px rgba(1,45,29,0.18)',
        opacity: Math.min(1, s * 1.5),
        transform: `scale(${0.6 + 0.4 * s})`,
        ...style,
      }}>
      {icon ? <Icon name={icon} size={size * 1.15} color={iconColor ?? foreground} strokeWidth={2.4} /> : null}
      {children}
    </div>
  );
}

export const headline: CSSProperties = {
  fontFamily: font.headline,
  fontWeight: 800,
  letterSpacing: '-0.035em',
  lineHeight: 1.02,
};
