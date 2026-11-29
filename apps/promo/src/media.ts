// What goes into the video. Drop files into public/ and point these at them.
// Anything left null shows a placeholder (screens) or an app trail photo (footage).

export type Clip = {
  /** Path inside public/, like 'screens/booking.mp4'. */
  src: string;
  /** Seconds into the file where the scene should start. */
  startAt?: number;
  /** 1 is normal speed. Screen recordings usually look better at 1.5 to 2.5. */
  speed?: number;
};

export const media: {
  screens: { booking: Clip | null; plant: Clip | null; feed: Clip | null };
  footage: { hook: Clip | null; flower: Clip | null; summit: Clip | null };
  /** Background track, like 'music.mp3'. */
  music: string | null;
} = {
  // iPhone screen recordings of the real app.
  screens: {
    booking: null, // browse trails → pick a date → book and pay
    plant: null, // scan a leaf or flower until the result shows
    feed: null, // post a summit photo, scroll the feed
  },
  // Real hiking footage. Vertical clips work best.
  footage: {
    hook: null, // summit at sunrise
    flower: null, // a flower or leaf on the trail
    summit: null, // friends at the peak
  },
  music: null,
};

/** Trail photos from the app, used until real footage is in. */
export const photos = {
  hook: 'photos/mt-ulap.jpg',
  flower: 'photos/mt-ugo-traverse.jpg',
  summit: 'photos/mt-pulag-ambangeg.jpg',
};
