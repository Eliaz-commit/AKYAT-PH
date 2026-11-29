import lines from './voiceover-lines.json';
import voiceover from './voiceover.json';

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

/** Each voice line starts this many frames into its scene. Matches scripts/voiceover.mjs. */
export const VOICE_LEAD = Math.round(0.15 * FPS);

export type SceneId = 'hook' | 'oldway' | 'book' | 'plant' | 'summit' | 'end';

/** Where a scene sits on the timeline, from src/voiceover-lines.json. */
export function scene(id: SceneId) {
  const line = lines.find((l) => l.id === id);
  if (!line) throw new Error(`No line "${id}" in voiceover-lines.json`);
  return {
    from: Math.round(line.start * FPS),
    durationInFrames: Math.round((line.end - line.start) * FPS),
  };
}

export const DURATION = Math.round(Math.max(...lines.map((l) => l.end)) * FPS);

/** The voice clips made so far by `pnpm voiceover`. */
export const voiceClips = lines.flatMap((line) => {
  const clip = (voiceover as Record<string, { seconds: number } | undefined>)[line.id];
  return clip ? [{ id: line.id, from: Math.round(line.start * FPS) + VOICE_LEAD, ...clip }] : [];
});
