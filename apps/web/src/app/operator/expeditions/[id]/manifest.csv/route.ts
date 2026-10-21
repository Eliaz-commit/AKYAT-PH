import type { NextRequest } from "next/server";
import { getOperatorContext } from "@/lib/operator";
import { ageOn } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

// The manifest LGU and DENR desks ask for. It holds participants' birthdates and
// emergency contacts (sensitive personal information under RA 10173), so it is never
// cached and RLS limits it to the trip's own operator staff.

const ON_MANIFEST = ["held", "confirmed", "checked_in", "completed"] as const;

const STATUS: Record<string, string> = {
  held: "Unpaid hold",
  confirmed: "Paid",
  checked_in: "Checked in",
  completed: "Completed",
};

/** Quotes a CSV field, and defuses values a spreadsheet would run as a formula. */
function cell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export async function GET(
  _request: NextRequest,
  { params }: RouteContext<"/operator/expeditions/[id]/manifest.csv">,
) {
  const { id } = await params;
  const ctx = await getOperatorContext();
  if (!ctx) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const { data: e } = await supabase
    .from("expeditions")
    .select("id, title, start_date, end_date, trails (name), permits (lgu_ref, pamb_ref)")
    .eq("id", id)
    .eq("operator_id", ctx.operator.id)
    .maybeSingle();
  if (!e) return new Response("Not found", { status: 404 });

  const { data: bookings, error } = await supabase
    .from("bookings")
    .select(
      `reference, status,
       participants (full_name, birthdate, phone, emergency_contact_name, emergency_contact_phone, is_booker, created_at,
                     clearances (kind, status))`,
    )
    .eq("expedition_id", id)
    .in("status", ON_MANIFEST)
    .order("created_at");
  if (error) return new Response("Couldn't build the manifest", { status: 500 });

  const header = [
    "No.",
    "Full name",
    "Birthdate",
    "Age",
    "Phone",
    "Emergency contact",
    "Emergency phone",
    "Medical certificate",
    "Orientation",
    "Fees",
    "Booking ref",
    "Booking status",
  ];
  const lines = [header.map(cell).join(",")];
  let n = 0;
  for (const b of bookings) {
    const people = [...b.participants].sort(
      (x, y) =>
        Number(y.is_booker) - Number(x.is_booker) || x.created_at.localeCompare(y.created_at),
    );
    for (const p of people) {
      const status = (kind: string) =>
        p.clearances.find((c) => c.kind === kind)?.status ?? "missing";
      lines.push(
        [
          ++n,
          p.full_name,
          p.birthdate,
          ageOn(p.birthdate, e.start_date),
          p.phone,
          p.emergency_contact_name,
          p.emergency_contact_phone,
          status("medical"),
          status("orientation"),
          status("fees"),
          b.reference,
          STATUS[b.status] ?? b.status,
        ]
          .map(cell)
          .join(","),
      );
    }
  }

  const slug = e.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  // The BOM makes Excel read the file as UTF-8, so names like "Peñaflor" survive.
  const BOM = String.fromCharCode(0xfeff);
  return new Response(`${BOM}${lines.join("\r\n")}\r\n`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="manifest-${slug}-${e.start_date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
