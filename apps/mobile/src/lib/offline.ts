// Offline trail packs: a trail's whole page (stops, elevation profile, upcoming trips
// with itineraries and meeting points, reviews) kept on the phone, for the trail where
// there's no signal. Hikers save any trail from its page; trails of trips they booked in
// the next two weeks are saved for them. Packs hold public trail data only, never booking
// or hiker details.

import { Image } from 'expo-image';

import { trailPhotoUri } from '@/components/trail-image';
import { fetchTrail, type TrailData } from './trail-data';

const INDEX = 'akyatph.packs';
const PACK = (slug: string) => `akyatph.pack.${slug}`;
/** Booked trails refresh at most this often. */
const REFRESH_MS = 12 * 60 * 60 * 1000;

export type PackInfo = { slug: string; name: string; savedAt: string };

function read<T>(key: string): T | null {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) globalThis.localStorage?.removeItem(key);
    else globalThis.localStorage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** Saved packs, newest first. */
export function listPacks(): PackInfo[] {
  return (read<PackInfo[]>(INDEX) ?? []).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function packInfo(slug: string): PackInfo | null {
  return listPacks().find((p) => p.slug === slug) ?? null;
}

export function loadPack(slug: string): { savedAt: string; data: TrailData } | null {
  return read(PACK(slug));
}

/** Keeps a trail's page on the phone, with its cover photo. False if storage is full. */
export function savePack(data: TrailData): boolean {
  const savedAt = new Date().toISOString();
  if (!write(PACK(data.trail.slug), { savedAt, data })) return false;
  const others = listPacks().filter((p) => p.slug !== data.trail.slug);
  write(INDEX, [{ slug: data.trail.slug, name: data.trail.name, savedAt }, ...others]);
  if (data.trail.photo_path) {
    void Image.prefetch(trailPhotoUri(data.trail.photo_path), 'disk').catch(() => false);
  }
  return true;
}

export function removePack(slug: string) {
  write(PACK(slug), null);
  write(
    INDEX,
    listPacks().filter((p) => p.slug !== slug),
  );
}

/**
 * Saves (or refreshes) packs for trails the hiker is booked on soon. Quiet: a trail that
 * won't load now is tried again next time.
 */
export async function packBookedTrails(slugs: string[]) {
  const now = Date.now();
  for (const slug of new Set(slugs)) {
    const info = packInfo(slug);
    if (info && now - Date.parse(info.savedAt) < REFRESH_MS) continue;
    try {
      const data = await fetchTrail(slug);
      if (data) savePack(data);
    } catch {
      // No signal: keep whatever was saved before.
    }
  }
}

/**
 * A trail's page from the network, keeping its saved pack current; or, with no signal,
 * from the pack (offlineSince says when it was saved).
 */
export async function loadTrail(
  slug: string,
): Promise<{ data: TrailData | null; offlineSince: string | null }> {
  try {
    const data = await fetchTrail(slug);
    if (data && packInfo(slug)) savePack(data);
    return { data, offlineSince: null };
  } catch (error) {
    const pack = loadPack(slug);
    if (pack) return { data: pack.data, offlineSince: pack.savedAt };
    throw error;
  }
}
