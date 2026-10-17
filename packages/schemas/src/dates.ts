// Trips run on Philippine time (UTC+8, no daylight saving). These mirror
// public.manila_today() so apps and the database agree on what "today" is.

const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

/** Today's date in Manila as YYYY-MM-DD. */
export function manilaToday(now: Date = new Date()): string {
  return new Date(now.getTime() + MANILA_OFFSET_MS).toISOString().slice(0, 10);
}

/** A timestamp shifted to Manila wall-clock time. Read it with the getUTC* methods. */
export function toManilaClock(timestamp: string | Date): Date {
  return new Date(new Date(timestamp).getTime() + MANILA_OFFSET_MS);
}
