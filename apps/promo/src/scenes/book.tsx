import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';

import { color, font } from '../brand';
import { Topo } from '../components/backdrop';
import { Icon, type IconName } from '../components/icon';
import { pop, usePop } from '../components/motion';
import { Phone, Screen } from '../components/phone';
import { Chip, headline } from '../components/text';
import { media } from '../media';

const STEPS: { at: number; text: string; icon: IconName }[] = [
  { at: 0, text: 'Hanapin ang trail', icon: 'search' },
  { at: 90, text: 'Pili ng date', icon: 'calendar' },
  { at: 180, text: 'Book & pay', icon: 'card' },
];

/** 8–17s. The app: browse trails → pick a trip date → book and pay. */
export function Book() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const rise = usePop(2, { damping: 18, stiffness: 110 });
  const current = STEPS.filter((s) => frame >= s.at).length - 1;

  return (
    <AbsoluteFill style={{ background: color.primary }}>
      <Topo stroke={color.primaryHover} opacity={0.55} />

      <div
        style={{
          position: 'absolute',
          top: 160,
          left: 80,
          right: 80,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
        <Chip
          icon="mountain"
          background="rgba(255,255,255,0.14)"
          foreground={color.white}
          size={32}
          style={{ boxShadow: 'none' }}>
          Sa AkyatPH
        </Chip>
        <div style={{ display: 'flex', gap: 14 }}>
          {STEPS.map((step, i) => (
            <div
              key={step.text}
              style={{
                width: i === current ? 64 : 20,
                height: 20,
                borderRadius: 999,
                background: i <= current ? color.accentBright : 'rgba(255,255,255,0.3)',
              }}
            />
          ))}
        </div>
      </div>

      <div style={{ position: 'absolute', top: 270, left: 80, right: 80, height: 240 }}>
        {STEPS.map((step, i) => {
          const next = STEPS[i + 1];
          const enter = pop(frame, fps, step.at + (i === 0 ? 6 : 0), { damping: 15 });
          const exit = next
            ? interpolate(frame, [next.at - 8, next.at], [0, 1], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              })
            : 0;
          return (
            <div
              key={step.text}
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                alignItems: 'flex-start',
                gap: 30,
                opacity: Math.min(1, enter * 1.4) * (1 - exit),
                transform: `translateY(${(1 - enter) * 80 - exit * 60}px)`,
              }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 104,
                  height: 104,
                  marginTop: 6,
                  borderRadius: 30,
                  background: color.accentBright,
                }}>
                <Icon name={step.icon} size={56} color={color.white} strokeWidth={2.4} />
              </div>
              <div style={{ ...headline, flex: 1, fontSize: 104, color: color.white }}>{step.text}</div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          position: 'absolute',
          top: 590,
          left: 0,
          right: 0,
          display: 'flex',
          justifyContent: 'center',
          transform: `translateY(${(1 - rise) * 1000}px)`,
        }}>
        <Phone width={560}>
          <Screen
            clip={media.screens.booking}
            file="booking.mp4"
            hint="Browse trails, pick a date, book and pay"
          />
        </Phone>
      </div>

      <div style={{ position: 'absolute', top: 660, right: 110, transform: 'rotate(6deg)' }}>
        <Chip
          icon="check"
          delay={228}
          background={color.primarySoft}
          foreground={color.heading}
          iconColor={color.success}
          size={40}>
          <span style={{ fontFamily: font.headline, fontWeight: 800 }}>Booked!</span>
        </Chip>
      </div>
    </AbsoluteFill>
  );
}
