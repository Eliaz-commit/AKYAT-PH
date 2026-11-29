import { AbsoluteFill, useCurrentFrame } from 'remotion';

import { color } from '../brand';
import { Backdrop } from '../components/backdrop';
import { usePop } from '../components/motion';
import { Phone, Screen } from '../components/phone';
import { Chip, PopWords, headline } from '../components/text';
import { media, photos } from '../media';
import { scene } from '../timing';

/** 17–21s. New: snap a leaf or flower on the trail and the app names it. */
export function Plant() {
  const frame = useCurrentFrame();
  const enter = usePop(4, { damping: 16, stiffness: 140 });
  const float = (offset: number) => Math.sin((frame + offset) / 9) * 10;

  return (
    <AbsoluteFill style={{ background: color.forestDeep }}>
      <Backdrop
        clip={media.footage.flower}
        photo={photos.flower}
        duration={scene('plant').durationInFrames}
        zoom={[1.25, 1.15]}
        position="60% 50%"
        blur={media.footage.flower ? 0 : 12}
      />
      <AbsoluteFill style={{ background: 'rgba(13,42,31,0.72)' }} />

      <div style={{ position: 'absolute', top: 160, left: 80, right: 80 }}>
        <Chip icon="leaf" background={color.amberSoft} foreground={color.amberText} size={32}>
          NEW · Plant ID
        </Chip>
        <PopWords
          text={'Picture lang,\nalam mo na.'}
          delay={6}
          stagger={3}
          accent={{ words: ['alam', 'mo', 'na.'], color: color.primarySoft }}
          style={{ ...headline, marginTop: 34, fontSize: 112, color: color.white }}
        />
      </div>

      <div
        style={{
          position: 'absolute',
          top: 650,
          left: 0,
          right: 0,
          display: 'flex',
          justifyContent: 'center',
          opacity: Math.min(1, enter * 1.4),
          transform: `translateY(${(1 - enter) * 160}px) scale(${0.9 + 0.1 * enter})`,
        }}>
        <Phone width={500}>
          <Screen clip={media.screens.plant} file="plant.mp4" hint="Scan a leaf or flower until the result shows" />
        </Phone>
      </div>

      <div style={{ position: 'absolute', top: 1010, left: 40, transform: `translateY(${float(0)}px) rotate(-6deg)` }}>
        <Chip icon="leaf" delay={30} iconColor={color.success} size={40}>
          Leaf
        </Chip>
      </div>
      <div style={{ position: 'absolute', top: 1250, right: 40, transform: `translateY(${float(20)}px) rotate(5deg)` }}>
        <Chip icon="flower" delay={44} iconColor={color.accentBright} size={40}>
          Flower
        </Chip>
      </div>
    </AbsoluteFill>
  );
}
