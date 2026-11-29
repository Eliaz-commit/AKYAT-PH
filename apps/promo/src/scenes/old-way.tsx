import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

import { color, font } from '../brand';
import { Icon } from '../components/icon';
import { pop } from '../components/motion';
import { PopWords, headline } from '../components/text';

/** 2–8s. The old way: group posts, unanswered chats, payment screenshots. Then it all falls. */
export function OldWay() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const stress = interpolate(frame, [90, 150], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <AbsoluteFill style={{ background: color.surfaceSunken }}>
      <div style={{ position: 'absolute', top: 190, left: 80, right: 80 }}>
        <PopWords text="Ang hassle." style={{ ...headline, fontSize: 150, color: color.heading }} />
        <PopWords
          text="Scroll. Chat. Screenshot. Ulit."
          delay={14}
          stagger={5}
          style={{
            marginTop: 26,
            fontFamily: font.body,
            fontWeight: 600,
            fontSize: 46,
            color: color.textMuted,
          }}
        />
      </div>

      {ITEMS.map((item, i) => {
        const s = pop(frame, fps, item.at, { damping: 11, stiffness: 200 });
        const fall = Math.max(0, frame - (148 + i * 2));
        const wobble = Math.sin((frame + i * 13) / 2.6) * 1.8 * stress;
        const shake = Math.sin((frame + i * 7) * 1.3) * 6 * stress;
        const spin = fall * (i % 2 ? 1.3 : -1.3);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              ...item.pos,
              opacity: Math.min(1, s * 1.5),
              transform: `translate(${shake}px, ${fall * fall * 1.1}px) rotate(${item.rot + wobble + spin}deg) scale(${0.7 + 0.3 * s})`,
            }}>
            {item.node}
          </div>
        );
      })}
    </AbsoluteFill>
  );
}

const card: CSSProperties = {
  background: color.white,
  borderRadius: 30,
  boxShadow: '0 18px 44px rgba(15,23,42,0.12)',
  fontFamily: font.body,
};

function GroupPost() {
  return (
    <div style={{ ...card, width: 860, padding: 36 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 78,
            height: 78,
            borderRadius: 999,
            background: color.surfaceSunken,
          }}>
          <Icon name="users" size={40} color={color.textMuted} />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 34, color: color.textStrong }}>
            Weekend Hikers Group
          </div>
          <div style={{ fontSize: 26, color: color.textMuted }}>2h · Public group</div>
        </div>
      </div>
      <div style={{ marginTop: 24, fontSize: 38, lineHeight: 1.3, color: color.textBody }}>
        LF joiners! Pulag this Sat. PM for slots and rates.
      </div>
      <div style={{ marginTop: 22, fontSize: 26, fontWeight: 600, color: color.textMuted }}>
        148 comments
      </div>
    </div>
  );
}

function Bubble({ text, mine }: { text: string; mine?: boolean }) {
  return (
    <div
      style={{
        ...card,
        maxWidth: 720,
        padding: '26px 36px',
        borderRadius: 40,
        borderBottomRightRadius: mine ? 10 : 40,
        borderBottomLeftRadius: mine ? 40 : 10,
        background: mine ? '#DCE7F7' : color.white,
        fontSize: 40,
        lineHeight: 1.25,
        color: color.textStrong,
      }}>
      {text}
    </div>
  );
}

function Seen() {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        fontFamily: font.body,
        fontWeight: 600,
        fontSize: 28,
        color: color.textMuted,
      }}>
      <Icon name="eye" size={30} color={color.textMuted} />
      Seen 2h ago
    </div>
  );
}

function Receipt() {
  return (
    <div style={{ ...card, width: 420, padding: 30 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          fontSize: 26,
          fontWeight: 600,
          color: color.textMuted,
        }}>
        <Icon name="image" size={32} color={color.textMuted} />
        screenshot_0412.jpg
      </div>
      <div
        style={{
          marginTop: 20,
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          padding: 22,
          borderRadius: 18,
          background: color.surfaceSunken,
        }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 56,
            height: 56,
            borderRadius: 999,
            background: color.success,
          }}>
          <Icon name="check" size={34} color={color.white} strokeWidth={3} />
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 32, color: color.textStrong }}>Payment sent</div>
          <div style={{ fontSize: 22, color: color.textMuted }}>Ref 0412 8873</div>
        </div>
      </div>
    </div>
  );
}

const ITEMS: { at: number; pos: CSSProperties; rot: number; node: ReactNode }[] = [
  { at: 20, pos: { top: 560, left: 70 }, rot: -3, node: <GroupPost /> },
  { at: 46, pos: { top: 950, right: 70 }, rot: 2, node: <Bubble mine text="Hi po! May slots pa for Pulag?" /> },
  { at: 64, pos: { top: 1080, right: 70 }, rot: -1.5, node: <Bubble mine text="Hello po??" /> },
  { at: 76, pos: { top: 1196, right: 96 }, rot: 0, node: <Seen /> },
  {
    at: 94,
    pos: { top: 1270, left: 70 },
    rot: -2,
    node: <Bubble text="Send muna ng bayad, tapos screenshot po." />,
  },
  { at: 116, pos: { top: 1430, right: 100 }, rot: 5, node: <Receipt /> },
];
