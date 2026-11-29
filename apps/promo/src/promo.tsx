import { Audio } from '@remotion/media';
import { AbsoluteFill, Sequence, interpolate, staticFile } from 'remotion';

import { color } from './brand';
import { media } from './media';
import { Book } from './scenes/book';
import { End } from './scenes/end';
import { Hook } from './scenes/hook';
import { OldWay } from './scenes/old-way';
import { Plant } from './scenes/plant';
import { Summit } from './scenes/summit';
import { DURATION, FPS, scene, voiceClips } from './timing';

export function Promo() {
  return (
    <AbsoluteFill style={{ background: color.primary }}>
      <Sequence {...scene('hook')} name="Hook">
        <Hook />
      </Sequence>
      <Sequence {...scene('oldway')} name="Old way">
        <OldWay />
      </Sequence>
      <Sequence {...scene('book')} name="Book">
        <Book />
      </Sequence>
      <Sequence {...scene('plant')} name="Plant ID">
        <Plant />
      </Sequence>
      <Sequence {...scene('summit')} name="Summit + feed">
        <Summit />
      </Sequence>
      <Sequence {...scene('end')} name="End">
        <End />
      </Sequence>

      {voiceClips.map((clip) => (
        <Sequence
          key={clip.id}
          from={clip.from}
          durationInFrames={Math.ceil(clip.seconds * FPS) + 6}
          name={`Voice: ${clip.id}`}>
          <Audio src={staticFile(`voiceover/${clip.id}.mp3`)} />
        </Sequence>
      ))}

      {media.music ? (
        <Audio
          src={staticFile(media.music)}
          volume={(f) =>
            interpolate(f, [0, 12, DURATION - 30, DURATION], [0, 0.22, 0.22, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
            })
          }
        />
      ) : null}
    </AbsoluteFill>
  );
}
