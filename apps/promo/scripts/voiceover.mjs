// Makes the voiceover with ElevenLabs: one MP3 per line of src/voiceover-lines.json in
// public/voiceover/, and each clip's length in src/voiceover.json so the video plays it.
//
//   pnpm voiceover            every line
//   pnpm voiceover hook end   only these lines
//
// Needs ELEVENLABS_API_KEY in apps/promo/.env. Without ELEVENLABS_VOICE_ID it lists
// the voices on your account so you can pick one.

import { mkdir, readFile, writeFile } from 'node:fs/promises';

const API = 'https://api.elevenlabs.io/v1';
// Each line starts this long after its scene, so the cut lands before the voice.
const LEAD_SECONDS = 0.15;

const key = process.env.ELEVENLABS_API_KEY;
const voice = process.env.ELEVENLABS_VOICE_ID;
const model = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';

if (!key) {
  console.error('Add ELEVENLABS_API_KEY to apps/promo/.env first. See .env.example.');
  process.exit(1);
}

if (!voice) {
  const res = await fetch(`${API}/voices`, { headers: { 'xi-api-key': key } });
  if (!res.ok) fail('listing voices', res.status, await res.text());
  const { voices } = await res.json();
  console.log('Pick a voice and put its id in apps/promo/.env as ELEVENLABS_VOICE_ID:\n');
  for (const v of voices) {
    const labels = Object.values(v.labels ?? {}).join(', ');
    console.log(`  ${v.voice_id}  ${v.name}${labels ? `  (${labels})` : ''}`);
  }
  process.exit(0);
}

const root = new URL('..', import.meta.url);
const lines = JSON.parse(await readFile(new URL('src/voiceover-lines.json', root), 'utf8'));
const manifestUrl = new URL('src/voiceover.json', root);
const manifest = JSON.parse(await readFile(manifestUrl, 'utf8'));
const only = process.argv.slice(2);

await mkdir(new URL('public/voiceover/', root), { recursive: true });

for (const [i, line] of lines.entries()) {
  if (only.length && !only.includes(line.id)) continue;

  const res = await fetch(
    `${API}/text-to-speech/${voice}/with-timestamps?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: { 'xi-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({
        text: line.text,
        model_id: model,
        // The lines around this one, so the voice flows like one read.
        previous_text: lines[i - 1]?.text,
        next_text: lines[i + 1]?.text,
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.8,
          style: 0.35,
          use_speaker_boost: true,
          speed: line.speed ?? 1,
        },
      }),
    },
  );
  if (!res.ok) fail(`line "${line.id}"`, res.status, await res.text());

  const { audio_base64, alignment } = await res.json();
  const seconds = Math.round(alignment.character_end_times_seconds.at(-1) * 100) / 100;
  await writeFile(new URL(`public/voiceover/${line.id}.mp3`, root), Buffer.from(audio_base64, 'base64'));
  manifest[line.id] = { seconds };

  const room = Math.round((line.end - line.start - LEAD_SECONDS) * 100) / 100;
  console.log(`${line.id}: ${seconds}s (scene has ${room}s)`);
  if (seconds > room) {
    console.warn(`  Too long. Shorten the line, or add "speed": 1.1 (up to 1.2) to it and run again.`);
  }
}

await writeFile(manifestUrl, `${JSON.stringify(manifest, null, 2)}\n`);

function fail(what, status, body) {
  console.error(`ElevenLabs refused ${what} (${status}): ${body}`);
  process.exit(1);
}
