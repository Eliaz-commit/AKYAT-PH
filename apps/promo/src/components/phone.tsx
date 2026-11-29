import { Video } from '@remotion/media';
import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, staticFile } from 'remotion';

import { color, font } from '../brand';
import type { Clip } from '../media';
import { FPS } from '../timing';
import { Icon } from './icon';

/** An iPhone screen recording's shape (1179 × 2556). */
const SCREEN_RATIO = 1179 / 2556;

export function Phone({
  width,
  children,
  style,
}: {
  width: number;
  children: ReactNode;
  style?: CSSProperties;
}) {
  const bezel = Math.round(width * 0.034);
  const screenWidth = width - bezel * 2;
  const screenHeight = Math.round(screenWidth / SCREEN_RATIO);
  const radius = Math.round(width * 0.165);
  return (
    <div
      style={{
        width,
        height: screenHeight + bezel * 2,
        padding: bezel,
        borderRadius: radius,
        background: 'linear-gradient(145deg, #2B302D, #0B0F0D 40%)',
        boxShadow: '0 50px 90px rgba(0,0,0,0.38), inset 0 0 0 3px #3A403C',
        ...style,
      }}>
      <div
        style={{
          position: 'relative',
          width: screenWidth,
          height: screenHeight,
          borderRadius: radius - bezel,
          overflow: 'hidden',
          background: color.background,
        }}>
        {children}
        <div
          style={{
            position: 'absolute',
            top: screenWidth * 0.03,
            left: '50%',
            width: screenWidth * 0.3,
            height: screenWidth * 0.085,
            transform: 'translateX(-50%)',
            borderRadius: 999,
            background: '#000',
          }}
        />
      </div>
    </div>
  );
}

/** A screen recording, or a placeholder that says which file goes here. */
export function Screen({ clip, file, hint }: { clip: Clip | null; file: string; hint: string }) {
  if (clip) {
    return (
      <Video
        src={staticFile(clip.src)}
        trimBefore={Math.round((clip.startAt ?? 0) * FPS)}
        playbackRate={clip.speed ?? 1}
        muted
        objectFit="cover"
        style={{ width: '100%', height: '100%' }}
      />
    );
  }
  return (
    <AbsoluteFill
      style={{
        alignItems: 'center',
        justifyContent: 'center',
        gap: 22,
        padding: 40,
        textAlign: 'center',
        background: `linear-gradient(170deg, ${color.primarySoft}, ${color.background} 70%)`,
      }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 120,
          height: 120,
          borderRadius: 999,
          background: color.white,
          boxShadow: '0 10px 30px rgba(1,45,29,0.12)',
        }}>
        <Icon name="video" size={58} color={color.primary} />
      </div>
      <div style={{ fontFamily: font.headline, fontWeight: 800, fontSize: 40, color: color.heading }}>
        {file}
      </div>
      <div style={{ fontFamily: font.body, fontSize: 28, lineHeight: 1.35, color: color.textMuted }}>
        {hint}
      </div>
      <div
        style={{
          marginTop: 8,
          padding: '10px 22px',
          borderRadius: 999,
          border: `2px dashed ${color.borderStrong}`,
          fontFamily: font.body,
          fontWeight: 600,
          fontSize: 24,
          color: color.textMuted,
        }}>
        Screen recording goes here
      </div>
    </AbsoluteFill>
  );
}
