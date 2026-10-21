// Trip itineraries and trail waypoints, shared by the trail and booking pages.

export type ItineraryStop = { day: number; time: string; activity: string };

/** Itinerary JSON from the operator, keeping only well-formed stops. */
export function parseItinerary(value: unknown): ItineraryStop[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) =>
    item &&
    typeof item === "object" &&
    typeof item.day === "number" &&
    typeof item.activity === "string"
      ? [
          {
            day: item.day,
            time: typeof item.time === "string" ? item.time : "",
            activity: item.activity,
          },
        ]
      : [],
  );
}

/** The days an itinerary covers, in order. */
export function itineraryDays(stops: ItineraryStop[]): number[] {
  return [...new Set(stops.map((s) => s.day))].sort((a, b) => a - b);
}

export const WAYPOINT_LABEL: Record<string, string> = {
  jump_off: "Jump-off",
  ranger_station: "Ranger station",
  camp: "Camp",
  water: "Water source",
  summit: "Summit",
  viewpoint: "Viewpoint",
};
