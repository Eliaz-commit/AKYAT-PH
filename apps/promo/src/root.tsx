import { Composition } from 'remotion';

import { Promo } from './promo';
import { DURATION, FPS, HEIGHT, WIDTH } from './timing';

export function Root() {
  return (
    <Composition
      id="AkyatPromo"
      component={Promo}
      durationInFrames={DURATION}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  );
}
