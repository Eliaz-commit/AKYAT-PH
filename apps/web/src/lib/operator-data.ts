import "server-only";
import { manilaToday } from "@akyatph/schemas";
import type { TrailOption } from "@/app/operator/expeditions/expedition-form";
import type { PendingInvite } from "@/app/operator/team/team-controls";
import type { ExpeditionTableRow } from "@/components/dashboard/expedition-table";
import { parseProfile } from "@/components/elevation-profile";
import { ACTIVE_BOOKING_STATUSES } from "@/components/dashboard/status";
import { dateRange, shortDate, tripLength } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

// Reads for the operator dashboard. Every query runs as the signed-in user, so RLS
// limits rows to the user's own operator; the operator_id filters document intent.

const EXPEDITION_COLUMNS = `
  id, title, start_date, end_date, capacity, seats_taken, price_php, status,
  trails (name, slug, masl, difficulty, province, municipality),
  permits (stage, guide_id)
`;

export async function getExpeditions(operatorId: string, { upcomingOnly = false } = {}) {
  const supabase = await createClient();
  let query = supabase
    .from("expeditions")
    .select(EXPEDITION_COLUMNS)
    .eq("operator_id", operatorId)
    .order("start_date");
  if (upcomingOnly) {
    query = query.in("status", ["draft", "published"]).gte("end_date", manilaToday());
  }
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export type ExpeditionRow = Awaited<ReturnType<typeof getExpeditions>>[number];

/** Bookings that still hold seats, with each hiker's clearance checklist. */
export async function getActiveBookings(expeditionIds: string[]) {
  if (expeditionIds.length === 0) return [];
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, expedition_id, seats, total_php, status, participants (id, clearances (kind, status))",
    )
    .in("expedition_id", expeditionIds)
    .in("status", ACTIVE_BOOKING_STATUSES);
  if (error) throw error;
  return data;
}

/** The newest bookings across the operator's trips, for the live activity feed. */
export async function getRecentBookings(operatorId: string, limit = 8) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      "id, reference, seats, total_php, status, created_at, expeditions!inner (id, title, start_date, operator_id), participants (full_name, is_booker)",
    )
    .eq("expeditions.operator_id", operatorId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

/** The first participant marked as the booker, else the first listed. */
export function bookerName(participants: { full_name: string; is_booker: boolean }[]): string {
  return (participants.find((p) => p.is_booker) ?? participants[0])?.full_name ?? "A hiker";
}

export function toTableRow(e: ExpeditionRow, tags: string[] = []): ExpeditionTableRow {
  const trail = e.trails;
  return {
    id: e.id,
    trailName: trail?.name ?? "",
    title: e.title,
    place: [trail?.municipality, trail?.province].filter(Boolean).join(", "),
    masl: trail?.masl ?? 0,
    difficulty: trail?.difficulty ?? 1,
    dates: dateRange(e.start_date, e.end_date),
    length: tripLength(e.start_date, e.end_date),
    seatsTaken: e.seats_taken,
    capacity: e.capacity,
    stage: e.permits?.stage ?? null,
    status: e.status,
    tags,
  };
}

/** Published trails for the expedition form, with the stops its elevation chart marks. */
export async function getTrailOptions(): Promise<TrailOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("trails")
    .select(
      "id, name, masl, difficulty, typical_days, province, municipality, elevation_profile, waypoints (kind, name, elevation_m, km_from_start, sort_order)",
    )
    .eq("is_published", true)
    .order("name");
  if (error) throw error;
  return data.map((t) => ({
    id: t.id,
    name: t.name,
    masl: t.masl,
    difficulty: t.difficulty,
    typicalDays: t.typical_days,
    place: [t.municipality, t.province].filter(Boolean).join(", "),
    profile: parseProfile(t.elevation_profile),
    stops: [...t.waypoints].sort((a, b) => a.sort_order - b.sort_order),
  }));
}

/** The operator's members with names and emails (profiles are private; this goes through operator_team). */
export async function getTeam(operatorId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("operator_team", { p_operator_id: operatorId });
  if (error) throw error;
  return data;
}

/** Open invites, newest first. Only owners can read them (RLS). */
export async function getPendingInvites(operatorId: string): Promise<PendingInvite[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("operator_invites")
    .select("id, email, role, token, expires_at")
    .eq("operator_id", operatorId)
    .is("accepted_at", null)
    .is("revoked_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  const now = Date.now();
  return data.map((i) => {
    const expired = Date.parse(i.expires_at) < now;
    return {
      id: i.id,
      email: i.email,
      role: i.role,
      token: i.token,
      expired,
      expiry: expired ? "Expired" : `Expires ${shortDate(i.expires_at)}`,
    };
  });
}
