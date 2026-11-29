# AkyatPH promo video

A 30-second vertical (1080 × 1920) promo, built with [Remotion](https://www.remotion.dev).
The script lives in `src/voiceover-lines.json`: each line's text is the voiceover, and its
`start` and `end` set when that scene plays.

| Time | Scene | File |
|---|---|---|
| 0–2s | Summit at sunrise: "Akyat tayo this weekend?" | `src/scenes/hook.tsx` |
| 2–8s | The old way: group posts, chats, payment screenshots | `src/scenes/old-way.tsx` |
| 8–17s | Browse trails → pick a date → book and pay | `src/scenes/book.tsx` |
| 17–21s | Plant ID | `src/scenes/plant.tsx` |
| 21–27s | Summit badge, then the community feed | `src/scenes/summit.tsx` |
| 27–30s | Logo + "Book your next climb" | `src/scenes/end.tsx` |

## Commands (run in `apps/promo`)

- `pnpm studio` opens Remotion Studio to preview and scrub the video.
- `pnpm render` writes `out/akyatph-promo.mp4`.
- `pnpm voiceover` makes the voice with ElevenLabs (below).

## Adding the real footage

1. Record the app on an iPhone (Control Center → Screen Recording) and copy the files to
   `public/screens/`: `booking.mp4`, `plant.mp4`, `feed.mp4`.
2. Put hiking clips in `public/footage/` and music in `public/`.
3. Point `src/media.ts` at them. `startAt` skips into a clip and `speed` speeds it up.

Until then, screens show a placeholder and footage falls back to the app's trail photos.

## Voiceover

1. Copy `.env.example` to `.env` and paste your ElevenLabs API key.
2. Run `pnpm voiceover`. With no voice picked yet, it lists your voices. Put one in `.env`
   as `ELEVENLABS_VOICE_ID`.
3. Run `pnpm voiceover` again. It saves `public/voiceover/<line>.mp3` and warns if a line
   runs longer than its scene. To redo one line: `pnpm voiceover plant`.

ElevenLabs' free plan isn't licensed for commercial use. Use a paid plan for the version
you post.

## Licenses

Remotion is free for individuals and companies of up to 3 people. Use music and footage
that allow commercial use, like Pixabay Music or Pexels.
