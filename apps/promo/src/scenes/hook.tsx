import { AbsoluteFill } from 'remotion';

import { color } from '../brand';
import { Backdrop } from '../components/backdrop';
import { PopWords, headline } from '../components/text';
import { media, photos } from '../media';
import { scene } from '../timing';

/** 0–2s. Summit at sunrise: "Akyat tayo this weekend?" */
export function Hook() {
  return (
    <AbsoluteFill style={{ background: color.forestDeep }}>
      <Backdrop
        clip={media.footage.hook}
        photo={photos.hook}
        duration={scene('hook').durationInFrames}
        zoom={[1.2, 1.08]}
        position="28% 50%"
      />
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(217,119,6,0.30) 0%, rgba(0,0,0,0) 32%, rgba(1,45,29,0.2) 55%, rgba(1,45,29,0.9) 100%)',
        }}
      />
      <AbsoluteFill style={{ justifyContent: 'flex-end', padding: '0 70px 430px' }}>
        <PopWords
          text={'Akyat tayo\nthis weekend?'}
          delay={3}
          stagger={4}
          accent={{ words: ['weekend?'], color: color.amberSoft }}
          style={{
            ...headline,
            fontSize: 118,
            color: color.white,
            textShadow: '0 6px 30px rgba(0,0,0,0.35)',
          }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
}
