// Plant identification for My Finds. A photo is shrunk to 1280 px and re-encoded on
// the phone, which drops its EXIF (GPS included), then named by Pl@ntNet through the
// identify-plant Edge Function. Kept finds go to the private plant-photos bucket at
// <user_id>/<random>.jpg.
//
// With no signal on the trail, the photo waits in the app's documents folder and is
// identified the next time My Finds opens online.

import type { Tables } from '@akyatph/db';
import { manilaToday, PLANT_IDS_PER_DAY, type PlantOrgan } from '@akyatph/schemas';
import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { UserFacingError } from './errors';
import { supabase } from './supabase';

const BUCKET = 'plant-photos';
const MAX_SIDE = 1280;

export type PlantMatch = {
  scientificName: string;
  commonName: string | null;
  family: string | null;
  score: number;
};

export type TrailTag = { id: string; name: string; mountain: string };

export type FloraNote = Tables<'flora'>;

/** A photo and what Pl@ntNet thinks it shows, before the hiker keeps it. */
export type Identification = {
  photoUri: string;
  organ: PlantOrgan;
  matches: PlantMatch[];
  trail: TrailTag | null;
  spottedOn: string;
};

/** The request never reached the server: no signal. */
export class OfflineError extends Error {}

export function randomName() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Shrinks and re-encodes a photo as JPEG. The new file carries no EXIF. */
export async function preparePhoto(uri: string, width: number, height: number) {
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) {
    context.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75, base64: true });
  return { uri: saved.uri, base64: saved.base64 ?? '' };
}

/** Pl@ntNet's best matches for a photo, best first. Empty when it can't name the plant. */
export async function identifyPlant(base64: string, organ: PlantOrgan): Promise<PlantMatch[]> {
  const { data, error } = await supabase.functions.invoke<{ matches: PlantMatch[] }>(
    'identify-plant',
    { body: { image: base64, organ } },
  );
  if (error instanceof FunctionsFetchError) throw new OfflineError();
  if (error instanceof FunctionsHttpError) {
    const status = (error.context as Response).status;
    if (status === 429)
      throw new UserFacingError(
        `You've identified ${PLANT_IDS_PER_DAY} plants today. Try again tomorrow.`,
      );
    if (status === 401) throw new UserFacingError('Sign in to identify plants.');
    throw new UserFacingError("We couldn't identify this one right now. Try again in a bit.");
  }
  if (error || !data) throw error ?? new Error('No response');
  return data.matches;
}

/** The trail of the hike the hiker was booked on that day, if any. */
export async function trailOn(date: string): Promise<TrailTag | null> {
  const { data, error } = await supabase
    .from('bookings')
    .select('expedition:expeditions!inner(start_date, end_date, trail:trails(id, name, mountain))')
    .in('status', ['confirmed', 'checked_in', 'completed'])
    .lte('expedition.start_date', date)
    .gte('expedition.end_date', date)
    .limit(1);
  if (error) return null;
  return data[0]?.expedition.trail ?? null;
}

export async function readBytes(uri: string): Promise<ArrayBuffer> {
  if (Platform.OS === 'web') return (await fetch(uri)).arrayBuffer();
  const bytes = await new File(uri).bytes();
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** Uploads the photo and keeps the chosen match in My Finds. Returns the new find's id. */
export async function saveFind(
  userId: string,
  identification: Identification,
  chosen: number,
): Promise<string> {
  const match = identification.matches[chosen];
  const others = identification.matches
    .filter((_, i) => i !== chosen)
    .map((m) => ({
      scientific_name: m.scientificName,
      common_name: m.commonName,
      family: m.family,
      score: m.score,
    }));

  const path = `${userId}/${randomName()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, await readBytes(identification.photoUri), {
      contentType: 'image/jpeg',
      upsert: false,
    });
  if (uploadError)
    throw new UserFacingError("The photo didn't upload. Check your connection and try again.");

  const { data, error } = await supabase
    .from('plant_finds')
    .insert({
      photo_path: path,
      organ: identification.organ,
      scientific_name: match.scientificName,
      common_name: match.commonName,
      family: match.family,
      score: match.score,
      other_matches: others,
      trail_id: identification.trail?.id ?? null,
      spotted_on: identification.spottedOn,
    })
    .select('id')
    .single();
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
  return data.id;
}

export async function deleteFind(find: { id: string; photo_path: string }) {
  const { error } = await supabase.from('plant_finds').delete().eq('id', find.id);
  if (error) throw error;
  // The row is what My Finds shows. A photo left behind is only wasted space.
  await supabase.storage.from(BUCKET).remove([find.photo_path]);
}

/** Signed URLs for find photos, by path. Valid for an hour. */
export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600);
  if (error) throw error;
  return Object.fromEntries(
    data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])),
  );
}

/** Field notes for the plants we have them for, by scientific name. */
export async function floraNotes(names: string[]): Promise<Record<string, FloraNote>> {
  if (names.length === 0) return {};
  const { data, error } = await supabase
    .from('flora')
    .select('*')
    .in('scientific_name', [...new Set(names)]);
  if (error) throw error;
  return Object.fromEntries(data.map((f) => [f.scientific_name, f]));
}

/** "Kapa-kapa", else the English name, else the scientific name. */
export function plantName(
  match: { scientificName: string; commonName: string | null },
  note?: FloraNote,
): string {
  return note?.local_name ?? note?.common_name ?? match.commonName ?? match.scientificName;
}

// ── The identification the result screen shows ──────────────────────────────
// It isn't in the database until the hiker keeps it, so the scanner hands it over here.

let current: Identification | null = null;

export function setCurrentIdentification(identification: Identification) {
  current = identification;
}

export function currentIdentification(): Identification | null {
  return current;
}

// ── Photos waiting for signal ───────────────────────────────────────────────

export type PendingPhoto = {
  id: string;
  userId: string;
  file: string;
  organ: PlantOrgan;
  spottedOn: string;
  /** Pl@ntNet looked and couldn't name it. Kept until the hiker removes it. */
  noMatch?: boolean;
};

const PENDING_KEY = 'akyatph.pendingPlantPhotos';

/** True where photos can wait for signal (not the web build). */
export const CAN_QUEUE_PHOTOS = Platform.OS !== 'web';

export function pendingPhotos(userId: string): PendingPhoto[] {
  return readPending().filter((p) => p.userId === userId);
}

function readPending(): PendingPhoto[] {
  try {
    return JSON.parse(globalThis.localStorage.getItem(PENDING_KEY) ?? '[]');
  } catch {
    return [];
  }
}

function writePending(list: PendingPhoto[]) {
  globalThis.localStorage.setItem(PENDING_KEY, JSON.stringify(list));
}

/** Keeps a prepared photo to identify later. */
export async function queuePhoto(userId: string, photoUri: string, organ: PlantOrgan) {
  const folder = new Directory(Paths.document, 'pending-plant-photos');
  folder.create({ intermediates: true, idempotent: true });
  const id = randomName();
  const destination = new File(folder, `${id}.jpg`);
  await new File(photoUri).copy(destination);
  writePending([
    ...readPending(),
    { id, userId, file: destination.uri, organ, spottedOn: manilaToday() },
  ]);
}

export function discardPending(id: string) {
  const item = readPending().find((p) => p.id === id);
  try {
    if (item) new File(item.file).delete();
  } catch {}
  writePending(readPending().filter((p) => p.id !== id));
}

let processing: Promise<number> | null = null;

/**
 * Identifies the hiker's waiting photos and keeps the best match of each in My Finds.
 * Stops at the first failure (still no signal, or the daily limit) and tries again next
 * time. Resolves to how many finds it saved. Concurrent calls share one run.
 */
export function processPending(userId: string): Promise<number> {
  processing ??= run(userId).finally(() => {
    processing = null;
  });
  return processing;
}

async function run(userId: string): Promise<number> {
  let saved = 0;
  for (const item of pendingPhotos(userId)) {
    if (item.noMatch) continue;
    const file = new File(item.file);
    if (!file.exists) {
      discardPending(item.id);
      continue;
    }
    try {
      const matches = await identifyPlant(await file.base64(), item.organ);
      if (matches.length === 0) {
        writePending(readPending().map((p) => (p.id === item.id ? { ...p, noMatch: true } : p)));
        continue;
      }
      const trail = await trailOn(item.spottedOn);
      await saveFind(
        userId,
        { photoUri: file.uri, organ: item.organ, matches, trail, spottedOn: item.spottedOn },
        0,
      );
      discardPending(item.id);
      saved++;
    } catch {
      break;
    }
  }
  return saved;
}
