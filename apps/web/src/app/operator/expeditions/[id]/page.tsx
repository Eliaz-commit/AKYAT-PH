import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CalendarDays, Download, MapPin, Pencil } from "lucide-react";
import { manilaToday, type ClearanceKind, type ClearanceStatus } from "@akyatph/schemas";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { LiveUpdates } from "@/components/dashboard/live-updates";
import { PageBody, PageHeader } from "@/components/dashboard/shell";
import {
  ACTIVE_BOOKING_STATUSES,
  BookingPill,
  ExpeditionPill,
  PAID_BOOKING_STATUSES,
} from "@/components/dashboard/status";
import { Card, Eyebrow, Meter, Skeleton, buttonClass } from "@/components/dashboard/ui";
import {
  addDays,
  ageOn,
  dateRange,
  formatDate,
  meetingTime,
  peso,
  plural,
  shortDate,
  tripLength,
} from "@/lib/format";
import { requireOperator } from "@/lib/operator";
import { bookerName } from "@/lib/operator-data";
import { createClient } from "@/lib/supabase/server";
import { DangerZone, PublishButton } from "./expedition-actions";
import { ManifestTable, type ManifestRow } from "./manifest-table";
import { PermitPanel } from "./permit-panel";
import { ReturnPanel } from "./return-panel";

export const metadata: Metadata = { title: "Manifest and permit" };

export default function ExpeditionPage({ params }: PageProps<"/operator/expeditions/[id]">) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <Expedition params={params} />
    </Suspense>
  );
}

async function load(id: string, operatorId: string) {
  const supabase = await createClient();
  const [expedition, bookings, guides, team] = await Promise.all([
    supabase
      .from("expeditions")
      .select(
        `id, title, start_date, end_date, capacity, seats_taken, min_participants, price_php, status,
         meeting_point, meeting_at,
         trails (name, masl, difficulty, province, municipality),
         permits (id, stage, lgu_ref, pamb_ref, guide_id, rejected_reason, cleared_at,
                  guides (full_name),
                  permit_events (id, from_stage, to_stage, actor_id, note, created_at))`,
      )
      .eq("id", id)
      .eq("operator_id", operatorId)
      .maybeSingle(),
    supabase
      .from("bookings")
      .select(
        `id, reference, seats, total_php, status, created_at, hold_expires_at, checked_in_at, cancel_reason,
         participants (id, full_name, birthdate, phone, emergency_contact_name, emergency_contact_phone,
                       is_booker, created_at,
                       clearances (id, kind, status, file_path))`,
      )
      .eq("expedition_id", id)
      .order("created_at"),
    supabase
      .from("guides")
      .select("id, full_name, accreditation_no")
      .eq("operator_id", operatorId)
      .order("full_name"),
    supabase.rpc("operator_team", { p_operator_id: operatorId }),
  ]);
  if (expedition.error) throw expedition.error;
  if (bookings.error) throw bookings.error;
  return {
    expedition: expedition.data,
    bookings: bookings.data,
    guides: guides.data ?? [],
    team: team.data ?? [],
  };
}

async function Expedition({ params }: Pick<PageProps<"/operator/expeditions/[id]">, "params">) {
  const { id } = await params;
  const { operator, user, role } = await requireOperator(`/operator/expeditions/${id}`);
  const { expedition: e, bookings, guides, team } = await load(id, operator.id);
  if (!e) notFound();

  const today = manilaToday();
  const trail = e.trails;
  const permit = e.permits;
  const active = bookings.filter((b) =>
    (ACTIVE_BOOKING_STATUSES as readonly string[]).includes(b.status),
  );
  const closed = bookings.filter((b) => !active.includes(b) && b.status !== "completed");
  const onManifest = bookings.filter((b) => active.includes(b) || b.status === "completed");
  const paid = bookings.filter((b) =>
    (PAID_BOOKING_STATUSES as readonly string[]).includes(b.status),
  );
  const held = active.filter((b) => b.status === "held");

  const rows: ManifestRow[] = onManifest.flatMap((b) =>
    [...b.participants]
      .sort(
        (x, y) =>
          Number(y.is_booker) - Number(x.is_booker) || x.created_at.localeCompare(y.created_at),
      )
      .map((p) => {
        const clearance = (kind: ClearanceKind) => {
          const c = p.clearances.find((x) => x.kind === kind);
          return c
            ? { id: c.id, status: c.status as ClearanceStatus, hasFile: Boolean(c.file_path) }
            : null;
        };
        return {
          participantId: p.id,
          bookingId: b.id,
          reference: b.reference,
          bookingStatus: b.status,
          isBooker: p.is_booker,
          name: p.full_name,
          age: ageOn(p.birthdate, e.start_date),
          phone: p.phone,
          emergency: `${p.emergency_contact_name} · ${p.emergency_contact_phone}`,
          medical: clearance("medical"),
          orientation: clearance("orientation"),
          fees: clearance("fees"),
          holdExpiresAt: b.hold_expires_at,
        };
      }),
  );

  // Teammates are named from the team list; admins and former teammates aren't on it.
  const names = new Map(team.map((m) => [m.user_id, m.full_name || m.email]));
  const events = [...(permit?.permit_events ?? [])]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map((ev) => ({
      ...ev,
      actor:
        ev.actor_id === user.id
          ? "You"
          : ev.actor_id
            ? (names.get(ev.actor_id) ?? "Someone outside your team")
            : "AkyatPH",
    }));
  const isOwner = role === "owner";
  const canCheckIn = permit?.stage === "cleared" && today >= addDays(e.start_date, -1);

  return (
    <>
      <PageHeader
        crumbs={[
          { href: "/operator", label: "Operator" },
          { href: "/operator/expeditions", label: "Expeditions" },
          { label: dateRange(e.start_date, e.end_date) },
        ]}
        title={e.title}
        badges={
          <>
            {trail && (
              <span className="rounded-full bg-primary px-2.5 py-1 text-[11px] font-bold text-white">
                ▲ {trail.masl.toLocaleString("en-PH")} MASL
              </span>
            )}
            {trail && <DifficultyBadge level={trail.difficulty} />}
            <ExpeditionPill status={e.status} seatsTaken={e.seats_taken} capacity={e.capacity} />
          </>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="size-4" aria-hidden />
              {dateRange(e.start_date, e.end_date)} · {tripLength(e.start_date, e.end_date)}
            </span>
            {trail && (
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4" aria-hidden />
                {trail.name} · {[trail.municipality, trail.province].filter(Boolean).join(", ")}
              </span>
            )}
          </span>
        }
        actions={
          <>
            <LiveUpdates expeditionId={e.id} />
            <a
              href={`/operator/expeditions/${e.id}/manifest.csv`}
              className={buttonClass("secondary")}
              download
            >
              <Download className="size-4" aria-hidden />
              Export CSV for LGU &amp; DENR
            </a>
            {isOwner && e.status === "draft" && (
              <>
                <Link
                  href={`/operator/expeditions/${e.id}/edit`}
                  className={buttonClass("secondary")}
                >
                  <Pencil className="size-4" aria-hidden />
                  Edit
                </Link>
                <PublishButton
                  expeditionId={e.id}
                  verified={operator.verification_status === "verified"}
                />
              </>
            )}
          </>
        }
      />

      <PageBody className="flex flex-col gap-6">
        {e.status === "completed" && (
          <p className="rounded-card border border-line bg-surface-sunken px-4 py-3 text-sm text-body">
            This trip ended on {formatDate(e.end_date)}. Its manifest and permit stay here as a
            record and can&apos;t change.
          </p>
        )}
        {(e.status === "published" || e.status === "completed") && (
          <ReturnPanel expeditionId={e.id} />
        )}
        {permit && (
          <PermitPanel
            expeditionId={e.id}
            stage={permit.stage}
            lguRef={permit.lgu_ref}
            pambRef={permit.pamb_ref}
            guideName={permit.guides?.full_name ?? null}
            rejectedReason={permit.rejected_reason}
            events={events}
            guides={guides}
            locked={e.status === "cancelled" || e.status === "completed"}
          />
        )}

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
          <Card id="manifest" className="min-w-0 scroll-mt-6">
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
              <div>
                <h2 className="text-xl font-semibold">Manifest</h2>
                <p className="text-sm text-muted">
                  Medical files are private. Links expire after a minute and aren&apos;t stored.
                </p>
              </div>
            </div>
            <ManifestTable rows={rows} canCheckIn={canCheckIn} />
          </Card>

          <div className="flex flex-col gap-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <Eyebrow>Seats</Eyebrow>
                <span className="text-sm font-bold text-ink">
                  {Math.round((e.seats_taken / e.capacity) * 100)}% full
                </span>
              </div>
              <p className="mt-2 font-headline text-4xl font-extrabold text-ink">
                {e.seats_taken}
                <span className="text-xl font-semibold text-muted"> / {e.capacity}</span>
              </p>
              <div className="mt-3">
                <Meter value={e.seats_taken} max={e.capacity} />
              </div>
              <p className="mt-2 text-sm text-muted">
                {plural(e.capacity - e.seats_taken, "seat")} left · runs with {e.min_participants}+
              </p>
            </Card>

            <Card className="p-5">
              <Eyebrow>Payments</Eyebrow>
              <dl className="mt-3 flex flex-col gap-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Paid ({paid.length})</dt>
                  <dd className="font-semibold text-ink">
                    {peso(paid.reduce((n, b) => n + Number(b.total_php), 0))}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted">Unpaid holds ({held.length})</dt>
                  <dd className="font-semibold text-ink">
                    {plural(
                      held.reduce((n, b) => n + b.seats, 0),
                      "seat",
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-3 border-t border-line pt-2">
                  <dt className="text-muted">Price per hiker</dt>
                  <dd className="font-semibold text-ink">{peso(Number(e.price_php))}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-muted">
                Unpaid holds release their seats when the hold runs out.
              </p>
            </Card>

            <Card className="p-5">
              <Eyebrow>Meeting point</Eyebrow>
              <p className="mt-2 text-sm font-semibold text-ink">{e.meeting_point ?? "Not set"}</p>
              {e.meeting_at && <p className="text-sm text-muted">{meetingTime(e.meeting_at)}</p>}
            </Card>

            {closed.length > 0 && (
              <Card className="p-5">
                <Eyebrow>Cancelled and expired</Eyebrow>
                <ul className="mt-3 flex flex-col gap-3">
                  {closed.map((b) => (
                    <li key={b.id} className="flex items-start justify-between gap-3 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink">
                          {bookerName(b.participants)}
                        </p>
                        <p className="text-xs text-muted">
                          {b.reference} · {plural(b.seats, "seat")} · {shortDate(b.created_at)}
                        </p>
                      </div>
                      <BookingPill status={b.status} />
                    </li>
                  ))}
                </ul>
              </Card>
            )}

            {isOwner && (
              <DangerZone expeditionId={e.id} status={e.status} activeBookings={active.length} />
            )}
          </div>
        </div>
      </PageBody>
    </>
  );
}

function DetailSkeleton() {
  return (
    <>
      <div className="border-b border-line bg-surface-elevated px-4 py-6 md:px-8">
        <Skeleton className="h-5 w-64" />
        <Skeleton className="mt-3 h-9 w-96 max-w-full" />
      </div>
      <PageBody className="flex flex-col gap-6">
        <Skeleton className="h-64" />
        <Skeleton className="h-96" />
      </PageBody>
    </>
  );
}
