import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import {
  BadgeCheck,
  Check,
  Lock,
  Mail,
  MapPin,
  Navigation,
  Phone,
  TriangleAlert,
} from "lucide-react";
import { MEDICAL_RETENTION_DAYS, type ClearanceStatus, type PermitStage } from "@akyatph/schemas";
import { BookingPill } from "@/components/booking-pill";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { TrailPhoto } from "@/components/trail-photo";
import { requireUser } from "@/lib/auth";
import { dateRange, initials, meetingTime, peso, plural, shortDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import {
  BookingLive,
  CancelBooking,
  HoldCard,
  MedicalUpload,
  ReviewCard,
} from "./booking-controls";

export const metadata: Metadata = { title: "My booking" };

export default function BookingPage({ params }: PageProps<"/bookings/[id]">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 md:px-8 md:py-10">
      <Suspense fallback={<div className="h-[640px] skeleton rounded-card bg-surface-sunken" />}>
        <Booking params={params} />
      </Suspense>
    </main>
  );
}

async function load(id: string, userId: string) {
  const supabase = await createClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select(
      `id, reference, status, seats, total_php, hold_expires_at, cancel_reason,
       expeditions (id, title, start_date, end_date, meeting_point, meeting_at, inclusions,
                    trails (name, slug, masl, difficulty, photo_path),
                    operators (name, contact_phone, contact_email)),
       participants (id, full_name, is_booker, created_at, clearances (id, kind, status, note)),
       payments (status, provider),
       reviews (rating, body, operator_reply, hidden_reason)`,
    )
    .eq("id", id)
    // Operators can read their trips' bookings too; this page is the booker's.
    .eq("booker_id", userId)
    .order("created_at", { referencedTable: "participants" })
    .maybeSingle();
  if (!booking?.expeditions?.trails) return null;

  const [{ data: permit }, { data: config }] = await Promise.all([
    supabase
      .from("permits")
      .select("stage, rejected_reason, cleared_at, permit_events (to_stage, created_at)")
      .eq("expedition_id", booking.expeditions.id)
      .maybeSingle(),
    supabase.from("app_config").select("payments_mode").single(),
  ]);
  return {
    booking,
    trip: booking.expeditions,
    trail: booking.expeditions.trails,
    permit,
    paymentsTestMode: config?.payments_mode !== "live",
  };
}

async function Booking({ params }: Pick<PageProps<"/bookings/[id]">, "params">) {
  const { id } = await params;
  const user = await requireUser(`/bookings/${id}`);
  const data = await load(id, user.id);
  if (!data) notFound();
  const { booking, trip, trail, permit, paymentsTestMode } = data;
  const active = booking.status === "held" || booking.status === "confirmed";
  const paid = booking.payments.some((p) => p.status === "succeeded");
  const refunded = booking.payments.some((p) => p.status === "refunded");
  // A PayMongo payment stays paid until its refund lands, days after a cancellation.
  const refunding = paid && (booking.status === "cancelled" || booking.status === "expired");
  const testMode = booking.payments.some((p) => p.provider === "mock");
  const operator = trip.operators;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href="/bookings" className="text-sm font-semibold text-muted hover:text-primary">
          ← My bookings
        </Link>
        <div className="flex items-center gap-3">
          {active && <BookingLive bookingId={booking.id} expeditionId={trip.id} />}
          <span className="rounded-lg bg-surface-sunken px-2.5 py-1 font-mono text-sm font-semibold text-body">
            {booking.reference}
          </span>
        </div>
      </div>

      <section className="overflow-hidden rounded-card border border-line bg-surface-elevated">
        <TrailPhoto
          trail={trail}
          alt={trail.name}
          sizes="(min-width: 768px) 768px, 100vw"
          className="h-48"
        >
          <div className="absolute top-3 left-3">
            {/* Keyed by status, so a live change (paid, checked in) fades the new pill in. */}
            <BookingPill key={booking.status} status={booking.status} />
          </div>
          <div className="absolute bottom-3 left-3 flex gap-2">
            <span className="rounded-full bg-[#012d1d]/80 px-2.5 py-1 text-xs font-bold text-white">
              ▲ {trail.masl.toLocaleString("en-PH")} MASL
            </span>
            <DifficultyBadge level={trail.difficulty} />
          </div>
        </TrailPhoto>
        <div className="flex flex-col gap-1.5 p-5">
          <h1 className="text-2xl font-bold tracking-tight">{trail.name}</h1>
          <p className="text-muted">{trip.title}</p>
          <p className="text-sm text-muted">
            {dateRange(trip.start_date, trip.end_date)} · {operator?.name}
          </p>
          <p className="inline-flex items-center gap-1.5 self-start rounded-full bg-primary-soft px-2.5 py-1 text-xs font-bold text-primary">
            <BadgeCheck className="size-3.5" aria-hidden />
            Verified operator
          </p>
          {booking.cancel_reason && !active && (
            <p className="mt-1 text-sm text-muted">Reason: {booking.cancel_reason}</p>
          )}
        </div>
      </section>

      {booking.status === "completed" && (
        <ReviewCard
          bookingId={booking.id}
          operatorName={operator?.name ?? "the operator"}
          review={booking.reviews}
        />
      )}

      {booking.status === "held" && (
        <HoldCard
          bookingId={booking.id}
          holdExpiresAt={booking.hold_expires_at}
          seats={booking.seats}
          total={Number(booking.total_php)}
          trailSlug={trail.slug}
          testMode={paymentsTestMode}
        />
      )}

      {permit && booking.status !== "held" && booking.status !== "expired" && (
        <PermitTimeline permit={permit} />
      )}

      <Card title={`Your group (${booking.participants.length})`}>
        <ul className="flex flex-col gap-3">
          {booking.participants.map((p) => {
            const medical = p.clearances.find((c) => c.kind === "medical");
            const status = (medical?.status ?? "missing") as ClearanceStatus;
            const needsFile = status === "missing" || status === "rejected";
            const others = p.clearances.filter((c) => c.kind !== "medical");
            return (
              <li
                key={p.id}
                className={`flex flex-col gap-2 rounded-xl border p-4 ${
                  needsFile ? "border-red-200 bg-red-50/50" : "border-line"
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span
                    className={`flex size-10 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      needsFile ? "bg-red-100 text-danger" : "bg-primary-soft text-primary"
                    }`}
                  >
                    {initials(p.full_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-ink">
                      {p.full_name}
                      {p.is_booker && (
                        <span className="ml-1.5 text-sm font-normal text-muted">(you)</span>
                      )}
                    </p>
                    <p className="text-sm text-muted">{p.is_booker ? "Primary booker" : "Hiker"}</p>
                  </div>
                  <ClearanceBadge status={status} />
                </div>
                {status === "rejected" && medical?.note && (
                  <p className="text-sm text-danger">{medical.note}</p>
                )}
                {others.length > 0 && (
                  <p className="text-sm text-muted">
                    {others
                      .map(
                        (c) =>
                          `${c.kind === "fees" ? "Park fees" : "Orientation"}: ${c.status === "verified" ? "done" : "pending"}`,
                      )
                      .join(" · ")}
                  </p>
                )}
                {active && needsFile && (
                  <MedicalUpload bookingId={booking.id} participantId={p.id} />
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 flex items-start gap-2 text-xs text-muted">
          <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          Medical files are private to you and your operator, and deleted {
            MEDICAL_RETENTION_DAYS
          }{" "}
          days after your climb.
        </p>
      </Card>

      <Card title="Trip essentials">
        {trip.meeting_point ? (
          <div className="flex items-center gap-3 rounded-xl border border-line p-3">
            <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-ink">{trip.meeting_point}</p>
              <p className="text-sm text-muted">
                {trip.meeting_at ? `Assembly ${meetingTime(trip.meeting_at)}` : "Assembly point"}
              </p>
            </div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(trip.meeting_point)}`}
              target="_blank"
              rel="noreferrer"
              aria-label={`Open ${trip.meeting_point} in maps`}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white hover:bg-primary-hover"
            >
              <Navigation className="size-4" aria-hidden />
            </a>
          </div>
        ) : (
          <p className="text-sm text-muted">The operator will confirm the meeting point.</p>
        )}
        {trip.inclusions.length > 0 && (
          <>
            <p className="mt-4 text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
              Included in your trip
            </p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {trip.inclusions.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2 rounded-lg bg-surface p-2.5 text-sm font-medium"
                >
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <section className="flex flex-wrap items-center gap-4 rounded-card border border-line bg-surface-elevated p-5">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 font-headline text-2xl font-bold text-ink">
            {peso(Number(booking.total_php))}
            {paid && !refunded && !refunding && (
              <span className="text-sm font-semibold text-primary">Paid</span>
            )}
            {refunding && <span className="text-sm font-semibold text-muted">Refund on the way</span>}
            {refunded && <span className="text-sm font-semibold text-muted">Refunded</span>}
          </p>
          <p className="text-sm text-muted">{plural(booking.seats, "hiker")}, all fees included</p>
        </div>
        {testMode && (
          <span className="rounded-full bg-surface-sunken px-2.5 py-1 text-xs font-bold text-muted">
            Test mode
          </span>
        )}
      </section>

      {(operator?.contact_phone || operator?.contact_email) && (
        <div className="flex flex-wrap justify-center gap-3">
          {operator.contact_phone && (
            <a
              href={`tel:${operator.contact_phone}`}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 font-semibold text-white hover:bg-primary-hover"
            >
              <Phone className="size-4" aria-hidden />
              Contact operator
            </a>
          )}
          {operator.contact_email && (
            <a
              href={`mailto:${operator.contact_email}?subject=${encodeURIComponent(booking.reference)}`}
              className="inline-flex items-center gap-2 rounded-full border-[1.5px] border-line-strong px-5 py-2.5 font-semibold text-body hover:bg-surface-sunken"
            >
              <Mail className="size-4" aria-hidden />
              Email {operator.name}
            </a>
          )}
        </div>
      )}

      {active && <CancelBooking bookingId={booking.id} held={booking.status === "held"} />}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface-elevated p-5">
      <h2 className="mb-4 text-xl font-semibold">{title}</h2>
      {children}
    </section>
  );
}

const CLEARANCE: Record<ClearanceStatus, { label: string; className: string }> = {
  missing: { label: "Medical certificate missing", className: "bg-red-100 text-danger" },
  submitted: { label: "Under review", className: "bg-amber-soft text-amber-text" },
  verified: { label: "Medical clearance verified", className: "bg-primary-soft text-primary" },
  rejected: { label: "Upload a new certificate", className: "bg-red-100 text-danger" },
};

function ClearanceBadge({ status }: { status: ClearanceStatus }) {
  const { label, className } = CLEARANCE[status];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${className}`}>{label}</span>;
}

const PERMIT_STEPS: { stage: Exclude<PermitStage, "rejected">; title: string; detail: string }[] = [
  { stage: "lgu_pending", title: "LGU endorsement", detail: "Municipal tourism office" },
  { stage: "pamb_pending", title: "PAMB permit", detail: "Protected Area Management Board" },
  { stage: "guide_pending", title: "Guide assignment", detail: "Accredited local guide" },
  { stage: "cleared", title: "Cleared to climb", detail: "Every permit is in place" },
];

function PermitTimeline({
  permit,
}: {
  permit: {
    stage: PermitStage;
    rejected_reason: string | null;
    cleared_at: string | null;
    permit_events: { to_stage: PermitStage; created_at: string }[];
  };
}) {
  if (permit.stage === "rejected") {
    return (
      <div className="flex gap-3 rounded-card border border-red-200 bg-red-50 p-5 text-danger">
        <TriangleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">Permit rejected</p>
          <p className="mt-0.5 text-sm">
            {permit.rejected_reason ?? "The park did not approve this trip."} The trip is cancelled
            and your payment is refunded in full.
          </p>
        </div>
      </div>
    );
  }

  const current = PERMIT_STEPS.findIndex((s) => s.stage === permit.stage);
  const cleared = permit.stage === "cleared";
  // A step finishes when the permit moves to the next stage.
  const finishedOn = (i: number) =>
    i === PERMIT_STEPS.length - 1
      ? permit.cleared_at
      : (permit.permit_events.find((e) => e.to_stage === PERMIT_STEPS[i + 1].stage)?.created_at ??
        null);

  return (
    <Card title="Permit status">
      <ol className="flex flex-col">
        {PERMIT_STEPS.map((step, i) => {
          const done = cleared || i < current;
          const now = !cleared && i === current;
          const last = i === PERMIT_STEPS.length - 1;
          const date = done ? finishedOn(i) : null;
          return (
            <li key={step.stage} className="flex gap-3">
              <span className="flex flex-col items-center">
                <span
                  className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 ${
                    done
                      ? "border-primary bg-primary text-white"
                      : now
                        ? "border-terracotta bg-terracotta text-white"
                        : "border-line-strong bg-surface-elevated"
                  }`}
                >
                  {done ? (
                    <Check className="size-4" aria-hidden />
                  ) : now ? (
                    <span className="size-2 rounded-full bg-white" />
                  ) : null}
                </span>
                {!last && (
                  <span className={`w-0.5 flex-1 ${done ? "bg-primary" : "bg-line"}`} aria-hidden />
                )}
              </span>
              <div
                className={`mb-3 flex-1 rounded-xl px-3 py-2 ${now ? "border border-amber-border bg-amber-soft" : ""}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className={`font-semibold ${done || now ? "text-ink" : "text-muted"}`}>
                    {step.title}
                  </p>
                  <p
                    className={`text-xs font-bold ${now ? "text-terracotta uppercase" : "text-muted"}`}
                  >
                    {date
                      ? shortDate(date)
                      : now
                        ? "In progress"
                        : last
                          ? "Final"
                          : `Step ${i + 1}`}
                  </p>
                </div>
                <p className={`text-sm ${now ? "text-amber-text" : "text-muted"}`}>{step.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-1 text-sm text-muted">
        This updates as the operator files your permit. If it&apos;s rejected, you get a full
        refund.
      </p>
    </Card>
  );
}
