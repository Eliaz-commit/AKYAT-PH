import { toManilaClock } from "@akyatph/schemas";

// Same output as apps/mobile/src/lib/format.ts, so both apps write dates and money alike.

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** ₱5,500, or ₱5,500.50 when there are centavos. */
export function peso(amount: number): string {
  const whole = Number.isInteger(amount);
  return `₱${amount.toLocaleString("en-PH", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  })}`;
}

function parts(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return { year, month: MONTHS[month - 1], day, weekday };
}

/** Days between two YYYY-MM-DD dates, counting both. */
export function dayCount(start: string, end: string): number {
  const ms = Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`);
  return Math.round(ms / 86_400_000) + 1;
}

/** YYYY-MM-DD plus some days. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** "Day hike", or "2D1N" for a trip with nights. */
export function tripLength(start: string, end: string): string {
  const days = dayCount(start, end);
  return days <= 1 ? "Day hike" : `${days}D${days - 1}N`;
}

/** "Sat–Sun", or "Sat" for a day trip. */
export function weekdayRange(start: string, end: string): string {
  const a = parts(start).weekday;
  return start === end ? a : `${a}–${parts(end).weekday}`;
}

/** "Oct 24, 2026" from a YYYY-MM-DD date. */
export function formatDate(date: string): string {
  const d = parts(date);
  return `${d.month} ${d.day}, ${d.year}`;
}

/** "Oct 24–25, 2026", "Oct 31 – Nov 1, 2026", or "Oct 24, 2026" for a day trip. */
export function dateRange(start: string, end: string): string {
  if (start === end) return formatDate(start);
  const a = parts(start);
  const b = parts(end);
  if (a.year !== b.year) return `${formatDate(start)} – ${formatDate(end)}`;
  if (a.month !== b.month) return `${a.month} ${a.day} – ${b.month} ${b.day}, ${b.year}`;
  return `${a.month} ${a.day}–${b.day}, ${b.year}`;
}

/** "Oct 23 · 9:00 PM" in Manila time. */
export function meetingTime(timestamp: string): string {
  const t = toManilaClock(timestamp);
  return `${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()} · ${clock(t)}`;
}

/** "Oct 10" in Manila time. */
export function shortDate(timestamp: string): string {
  const t = toManilaClock(timestamp);
  return `${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()}`;
}

/** "Oct 10, 9:05 PM" in Manila time. */
export function dateTime(timestamp: string): string {
  return `${shortDate(timestamp)}, ${clock(toManilaClock(timestamp))}`;
}

function clock(t: Date): string {
  const hours = t.getUTCHours();
  const minutes = String(t.getUTCMinutes()).padStart(2, "0");
  return `${hours % 12 || 12}:${minutes} ${hours < 12 ? "AM" : "PM"}`;
}

/** "Just now", "5 min ago", "3 h ago", or the date for anything older than a day. */
export function timeAgo(timestamp: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - Date.parse(timestamp)) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)} h ago`;
  return shortDate(timestamp);
}

/** Whole years between a YYYY-MM-DD birthdate and another YYYY-MM-DD date. */
export function ageOn(birthdate: string, date: string): number {
  const [by, bm, bd] = birthdate.split("-").map(Number);
  const [y, m, d] = date.split("-").map(Number);
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "Bea Ramirez" → "BR" */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return letters.map((w) => w[0]!.toUpperCase()).join("") || "?";
}

/** Month, day, and weekday of a YYYY-MM-DD date, for calendar tiles. */
export function dateParts(date: string) {
  const { month, day, weekday } = parts(date);
  return { month, day, weekday };
}

/** "Sat, Oct 24 · 2D1N" */
export function tripLabel(start: string, end: string): string {
  const d = parts(start);
  return `${d.weekday}, ${d.month} ${d.day} · ${tripLength(start, end)}`;
}

/** "14:05" from a number of seconds. */
export function countdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** "Kabayan, Benguet" */
export function place(trail: { municipality: string | null; province: string }): string {
  return [trail.municipality, trail.province].filter(Boolean).join(", ");
}
