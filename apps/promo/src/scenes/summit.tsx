import { AbsoluteFill, Sequence, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

import { color, font } from '../brand';
import { Backdrop, Topo } from '../components/backdrop';
import { Icon } from '../components/icon';
import { pop, usePop } from '../components/motion';
import { Phone, Screen } from '../components/phone';
import { Chip, PopWords, headline } from '../components/text';
import { media, photos } from '../media';

const FEED_AT = 84;

/** 21–27s. Summit badge at the peak, then the post lands in the community feed. */
export function Summit() {
  return (
    <AbsoluteFill>
      <Badge />
      <Sequence from={FEED_AT} name="Feed">
        <Feed />
      </Sequence>
    </AbsoluteFill>
  );
}

function Badge() {
  const frame = useCurrentFrame();
  const medal = usePop(8, { damping: 9, stiffness: 150 });
  const burst = interpolate(frame, [12, 40], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

  return (
    <AbsoluteFill style={{ background: color.forestDeep }}>
      <Backdrop clip={media.footage.summit} photo={photos.summit} duration={FEED_AT + 12} zoom={[1.16, 1.06]} />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(1,45,29,0.78) 0%, rgba(1,45,29,0.1) 36%, rgba(1,45,29,0.15) 70%, rgba(1,45,29,0.7) 100%)',
        }}
      />
      <div style={{ position: 'absolute', top: 200, left: 80, right: 80 }}>
        <PopWords
          text="Summit na!"
          delay={2}
          stagger={4}
          style={{ ...headline, fontSize: 140, color: color.white, textShadow: '0 6px 30px rgba(0,0,0,0.3)' }}
        />
      </div>

      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 80 }}>
        <div style={{ position: 'relative', width: 380, height: 380 }}>
          {Array.from({ length: 10 }, (_, i) => {
            const angle = (i / 10) * Math.PI * 2;
            const distance = 210 + burst * 140;
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: 190 + Math.cos(angle) * distance - 9,
                  top: 190 + Math.sin(angle) * distance - 24,
                  width: 18,
                  height: 48,
                  borderRadius: 999,
                  background: i % 2 ? color.amberSoft : color.accentBright,
                  opacity: burst > 0 && burst < 1 ? 1 - burst : 0,
                  transform: `rotate(${(angle * 180) / Math.PI + 90}deg)`,
                }}
              />
            );
          })}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 999,
              background: `radial-gradient(circle at 35% 30%, ${color.accentBright}, ${color.accent} 70%)`,
              border: `16px solid ${color.accentSoft}`,
              boxShadow: '0 30px 80px rgba(172,52,0,0.55)',
              transform: `scale(${medal}) rotate(${(1 - medal) * -40}deg)`,
            }}>
            <Icon name="mountain" size={180} color={color.white} strokeWidth={2.2} />
          </div>
        </div>
        <Chip
          icon="check"
          delay={22}
          foreground={color.accent}
          size={38}
          style={{ marginTop: 56, fontFamily: font.headline, fontWeight: 800 }}>
          Summit badge earned
        </Chip>
      </AbsoluteFill>
    </AbsoluteFill>
  );
}

const COMMENTS = [
  { at: 30, name: 'J', text: 'Ganda ng view!' },
  { at: 46, name: 'M', text: 'Sama ako next time!' },
  { at: 62, name: 'R', text: 'Congrats sa summit!' },
];

function Feed() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const slide = usePop(0, { damping: 20, stiffness: 120 });

  return (
    <AbsoluteFill
      style={{
        background: color.background,
        transform: `translateY(${(1 - slide) * 1920}px)`,
        boxShadow: '0 -30px 80px rgba(0,0,0,0.3)',
      }}>
      <Topo stroke={color.primarySoft} opacity={0.8} />

      <div style={{ position: 'absolute', top: 180, left: 80, right: 80 }}>
        <PopWords
          text={'I-share sa\ncommunity'}
          delay={6}
          stagger={3}
          accent={{ words: ['community'], color: color.primary }}
          style={{ ...headline, fontSize: 116, color: color.heading }}
        />
      </div>

      <div style={{ position: 'absolute', top: 500, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
        <Phone width={520}>
          <Screen clip={media.screens.feed} file="feed.mp4" hint="Post a summit photo, then scroll the feed" />
        </Phone>
      </div>

      <div style={{ position: 'absolute', top: 580, left: 50, transform: 'rotate(-5deg)' }}>
        <Chip icon="verified" delay={18} background={color.primary} foreground={color.white} size={36}>
          Verified summit
        </Chip>
      </div>

      {COMMENTS.map((c, i) => {
        const s = pop(frame, fps, c.at, { damping: 13 });
        return (
          <div
            key={c.text}
            style={{
              position: 'absolute',
              top: 1130 + i * 140,
              left: 40,
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              padding: '20px 30px 20px 20px',
              borderRadius: 999,
              background: color.white,
              boxShadow: '0 16px 40px rgba(1,45,29,0.18)',
              fontFamily: font.body,
              fontWeight: 600,
              fontSize: 36,
              color: color.textStrong,
              opacity: Math.min(1, s * 1.5),
              transform: `translateX(${(1 - s) * -160}px) rotate(${i % 2 ? 2 : -2}deg)`,
            }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 64,
                height: 64,
                borderRadius: 999,
                background: i === 1 ? color.accentSoft : color.primarySoft,
                fontFamily: font.headline,
                fontWeight: 800,
                fontSize: 30,
                color: color.heading,
              }}>
              {c.name}
            </div>
            {c.text}
          </div>
        );
      })}

      {Array.from({ length: 9 }, (_, i) => {
        const t = frame - (24 + i * 7);
        if (t < 0 || t > 46) return null;
        const p = t / 46;
        const size = 56 + (i % 3) * 14;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: 780 + (i % 3) * 50 + Math.sin(t / 5 + i) * 26,
              top: 1500 - p * 620,
              opacity: p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3,
              transform: `scale(${Math.min(1, t / 6)})`,
            }}>
            <Icon
              name="heart"
              size={size}
              color={i % 2 ? color.accentBright : color.danger}
              fill={i % 2 ? color.accentBright : color.danger}
            />
          </div>
        );
      })}
    </AbsoluteFill>
  );
}
