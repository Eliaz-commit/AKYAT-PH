import { Video } from '@remotion/media';
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion';

import type { Clip } from '../media';
import { FPS } from '../timing';

/** Full-screen footage, or a trail photo with a slow zoom until footage is added. */
export function Backdrop({
  clip,
  photo,
  duration,
  zoom = [1.14, 1.03],
  position = '50% 50%',
  blur = 0,
}: {
  clip: Clip | null;
  photo: string;
  duration: number;
  zoom?: [number, number];
  /** Which part of the photo to keep in the tall frame (CSS object-position). */
  position?: string;
  blur?: number;
}) {
  const frame = useCurrentFrame();
  const scale = clip ? 1 : interpolate(frame, [0, duration], zoom);
  return (
    <AbsoluteFill
      style={{
        transform: `scale(${scale})`,
        filter: blur ? `blur(${blur}px)` : undefined,
      }}>
      {clip ? (
        <Video
          src={staticFile(clip.src)}
          trimBefore={Math.round((clip.startAt ?? 0) * FPS)}
          playbackRate={clip.speed ?? 1}
          muted
          objectFit="cover"
          style={{ width: '100%', height: '100%' }}
        />
      ) : (
        <Img
          src={staticFile(photo)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: position }}
        />
      )}
    </AbsoluteFill>
  );
}

/** Contour lines, like a topographic map, drifting slowly. */
export function Topo({ stroke, opacity = 1 }: { stroke: string; opacity?: number }) {
  const frame = useCurrentFrame();
  const drift = frame * 0.04;
  const rings = Array.from({ length: 16 }, (_, i) => {
    const base = 90 + i * 85;
    const points = Array.from({ length: 73 }, (_, k) => {
      const t = (k / 72) * Math.PI * 2;
      const r =
        base *
        (1 + 0.09 * Math.sin(3 * t + i * 0.45 + drift * 0.3) + 0.05 * Math.sin(5 * t - i * 0.7));
      return `${(760 + Math.cos(t) * r * 1.15).toFixed(1)},${(560 + Math.sin(t) * r).toFixed(1)}`;
    });
    return <polyline key={i} points={points.join(' ')} />;
  });
  return (
    <AbsoluteFill style={{ opacity }}>
      <svg width="100%" height="100%" viewBox="0 0 1080 1920" fill="none" stroke={stroke} strokeWidth={2.2}>
        {rings}
      </svg>
    </AbsoluteFill>
  );
}
