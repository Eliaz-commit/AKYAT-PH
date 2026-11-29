import { spring, useCurrentFrame, useVideoConfig, type SpringConfig } from 'remotion';

/** A 0 → 1 spring that starts `delay` frames into the current sequence. */
export function usePop(delay = 0, config: Partial<SpringConfig> = {}) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return spring({
    frame: frame - delay,
    fps,
    config: { damping: 14, stiffness: 170, mass: 0.8, ...config },
  });
}

/** Same as usePop, for use inside loops. */
export function pop(frame: number, fps: number, delay = 0, config: Partial<SpringConfig> = {}) {
  return spring({
    frame: frame - delay,
    fps,
    config: { damping: 14, stiffness: 170, mass: 0.8, ...config },
  });
}
