import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CircleAlert, Clock, FileText, Hourglass, Plus, Stethoscope } from "lucide-react";
import { manilaToday, toManilaClock } from "@akyatph/schemas";
import { ExpeditionTable } from "@/components/dashboard/expedition-table";
import { LiveUpdates } from "@/components/dashboard/live-updates";
import { PERMIT_STEPS, isPending } from "@/components/dashboard/permit";
import { PageBody } from "@/components/dashboard/shell";
import { BookingPill, PAID_BOOKING_STATUSES } from "@/components/dashboard/status";
import {
  Card,
  Eyebrow,
  EmptyState,
  Meter,
  Pill,
  Skeleton,
  buttonClass,
} from "@/components/dashboard/ui";
import {
  addDays,
  dateRange,
  dayCount,
  formatDate,
  initials,
  peso,
  plural,
  timeAgo,
} from "@/lib/format";
import { requireOperator, type Operator } from "@/lib/operator";
import { DOCUMENTS } from "@/lib/operator-documents";
import {
  bookerName,
  getActiveBookings,
  getExpeditions,
  getRecentBookings,
  toTableRow,
  type ExpeditionRow,
} from "@/lib/operator-data";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Operator overview" };

export default function OverviewPage() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview />
    </Suspense>
  );
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function greeting(now: Date): string {
  const hour = toManilaClock(now).getUTCHours();
  if (hour < 12) return "Magandang umaga";
  if (hour < 18) return "Magandang hapon";
  return "Magandang gabi";
}

/** Saturday and Sunday of the current week in Manila (on Sunday, yesterday and today). */
function thisWeekend(today: string): [string, string] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  const saturday = weekday === 0 ? addDays(today, -1) : addDays(today, 6 - weekday);
  return [saturday, addDays(saturday, 1)];
}

type Clearance = { kind: string; status: string };

/** Medical certificates per trip: still missing, and waiting for the operator to review. */
function medicalCounts(bookings: Awaited<ReturnType<typeof getActiveBookings>>) {
  const byTrip = new Map<string, { missing: number; toReview: number }>();
  for (const b of bookings) {
    const c = byTrip.get(b.expedition_id) ?? { missing: 0, toReview: 0 };
    for (const p of b.participants) {
      const medical = (p.clearances as Clearance[]).find((x) => x.kind === "medical");
      if (medical?.status === "submitted") c.toReview++;
      else if (medical?.status !== "verified") c.missing++;
    }
    byTrip.set(b.expedition_id, c);
  }
  return byTrip;
}

type QueueItem = {
  key: string;
  urgent: boolean;
  icon: typeof Clock;
  eyebrow: string;
  title: string;
  detail: string;
  href: string;
  cta: string;
  sortDays: number;
};

function buildQueue(
  upcoming: ExpeditionRow[],
  medical: ReturnType<typeof medicalCounts>,
  today: string,
): QueueItem[] {
  const items: QueueItem[] = [];
  for (const e of upcoming) {
    const days = dayCount(today, e.start_date) - 1;
    const when = days <= 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days left`;
    const trip = `${e.title} · ${dateRange(e.start_date, e.end_date)}`;
    const href = `/operator/expeditions/${e.id}`;

    if (e.status === "draft") {
      if (days <= 30) {
        items.push({
          key: `${e.id}-draft`,
          urgent: false,
          icon: FileText,
          eyebrow: `Draft · ${when}`,
          title: "Not published yet",
          detail: `${trip}. Hikers can't book it until you publish.`,
          href,
          cta: "Open draft",
          sortDays: days,
        });
      }
      continue;
    }

    const stage = e.permits?.stage;
    if (stage && isPending(stage) && days <= 30) {
      const step = PERMIT_STEPS.find((s) => s.stage === stage)!;
      items.push({
        key: `${e.id}-permit`,
        urgent: days <= 7,
        icon: Clock,
        eyebrow: `${when} · ${step.detail}`,
        title: `${step.title} pending`,
        detail:
          stage === "guide_pending"
            ? `${trip}. Assign an accredited guide to clear the permit.`
            : `${trip}.`,
        href: `${href}#permit`,
        cta: "Update permit",
        sortDays: days,
      });
    }

    const m = medical.get(e.id);
    if (m?.toReview) {
      items.push({
        key: `${e.id}-review`,
        urgent: false,
        icon: Stethoscope,
        eyebrow: "Medical certificates",
        title: `${plural(m.toReview, "certificate")} to review`,
        detail: `${trip}.`,
        href: `${href}#manifest`,
        cta: "Review",
        sortDays: days,
      });
    }
    if (m?.missing && days <= 14) {
      items.push({
        key: `${e.id}-missing`,
        urgent: days <= 3,
        icon: CircleAlert,
        eyebrow: "Fit-to-climb requirement",
        title: `${plural(m.missing, "hiker")} missing a medical certificate`,
        detail: `${trip}. They see an upload reminder on their booking.`,
        href: `${href}#manifest`,
        cta: "Open manifest",
        sortDays: days,
      });
    }
  }
  return items.sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.sortDays - b.sortDays);
}

async function getPaidThisMonth(operatorId: string, monthStart: string, nextMonth: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("bookings")
    .select("total_php, expeditions!inner (operator_id, start_date)")
    .eq("expeditions.operator_id", operatorId)
    .gte("expeditions.start_date", monthStart)
    .lt("expeditions.start_date", nextMonth)
    .in("status", PAID_BOOKING_STATUSES);
  return data ?? [];
}

async function Overview() {
  const { operator, user, role } = await requireOperator("/operator");
  const now = new Date();
  const today = manilaToday(now);
  const monthStart = `${today.slice(0, 7)}-01`;
  const [year, month] = today.split("-").map(Number);
  const nextMonth =
    month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const monthName = MONTH_NAMES[month - 1];

  const [expeditions, recent, paid] = await Promise.all([
    getExpeditions(operator.id),
    getRecentBookings(operator.id),
    getPaidThisMonth(operator.id, monthStart, nextMonth),
  ]);
  const upcoming = expeditions.filter(
    (e) => (e.status === "published" || e.status === "draft") && e.end_date >= today,
  );
  const published = upcoming.filter((e) => e.status === "published");
  const bookings = await getActiveBookings(published.map((e) => e.id));
  const medical = medicalCounts(bookings);
  const queue = buildQueue(upcoming, medical, today);

  const thisMonth = expeditions
    .filter((e) => e.status === "published" || e.status === "completed")
    .filter((e) => e.start_date >= monthStart && e.start_date < nextMonth);
  const seatsTaken = thisMonth.reduce((n, e) => n + e.seats_taken, 0);
  const seatsTotal = thisMonth.reduce((n, e) => n + e.capacity, 0);
  const permitsPending = published.filter((e) => e.permits && isPending(e.permits.stage));
  const paidTotal = paid.reduce((n, b) => n + Number(b.total_php), 0);

  const [saturday, sunday] = thisWeekend(today);
  const rows = upcoming.map((e) => {
    const tags: string[] = [];
    if (e.start_date <= sunday && e.end_date >= saturday) tags.push("weekend");
    if (queue.some((q) => q.key.startsWith(e.id))) tags.push("action");
    return toTableRow(e, tags);
  });

  const firstName = user.fullName.split(" ")[0];
  const clock = toManilaClock(now);

  return (
    <>
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line bg-surface-elevated px-4 py-6 md:px-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            {greeting(now)}
            {firstName ? `, ${firstName}` : ""}
          </h1>
          <p className="mt-1 text-muted">
            {DAY_NAMES[clock.getUTCDay()]}, {MONTH_NAMES[clock.getUTCMonth()]} {clock.getUTCDate()},{" "}
            {clock.getUTCFullYear()} · {operator.name}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <LiveUpdates />
          {role === "owner" && (
            <Link href="/operator/expeditions/new" className={buttonClass("primary")}>
              <Plus className="size-4" aria-hidden />
              New Expedition
            </Link>
          )}
        </div>
      </header>

      <PageBody className="flex flex-col gap-6">
        {operator.verification_status !== "verified" && <VerificationNotice operator={operator} />}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card className="p-5">
            <Eyebrow>Upcoming expeditions</Eyebrow>
            <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
              {published.length}
            </p>
            <p className="mt-3 truncate text-sm text-muted">
              {published[0]
                ? `Next: ${published[0].title} (${formatDate(published[0].start_date)})`
                : "Nothing published yet"}
            </p>
          </Card>
          <Card className="p-5">
            <div className="flex items-center justify-between">
              <Eyebrow>Seats booked ({monthName.slice(0, 3)})</Eyebrow>
              {seatsTotal > 0 && (
                <span className="text-sm font-bold text-ink">
                  {Math.round((seatsTaken / seatsTotal) * 100)}% full
                </span>
              )}
            </div>
            <p className="mt-3 font-headline text-4xl font-extrabold text-ink">
              {seatsTaken}
              <span className="text-xl font-semibold text-muted"> / {seatsTotal}</span>
            </p>
            <div className="mt-3">
              <Meter value={seatsTaken} max={seatsTotal} />
            </div>
            <p className="mt-2 text-sm text-muted">
              {plural(Math.max(0, seatsTotal - seatsTaken), "seat")} left this month
            </p>
          </Card>
          <Card
            className={`p-5 ${permitsPending.length > 0 ? "border-terracotta/40 bg-orange-50/40" : ""}`}
          >
            <Eyebrow className={permitsPending.length > 0 ? "text-terracotta" : ""}>
              Permits in progress
            </Eyebrow>
            <p
              className={`mt-3 font-headline text-4xl font-extrabold ${permitsPending.length > 0 ? "text-terracotta" : "text-ink"}`}
            >
              {permitsPending.length}
            </p>
            <p className="mt-3 text-sm text-muted">
              {permitsPending.length > 0 ? (
                <Link
                  href="/operator/permits"
                  className="font-semibold text-body hover:text-primary"
                >
                  Open the permit queue →
                </Link>
              ) : (
                "Every published trip is cleared"
              )}
            </p>
          </Card>
          <Card className="p-5">
            <Eyebrow>Bookings value ({monthName.slice(0, 3)})</Eyebrow>
            <p className="mt-3 font-headline text-4xl font-extrabold text-ink">{peso(paidTotal)}</p>
            <p className="mt-3 text-sm text-muted">
              From {plural(paid.length, "paid booking")} on {monthName} trips
            </p>
          </Card>
        </div>

        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Card>
            <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
              <div>
                <h2 className="text-xl font-semibold">Upcoming expeditions</h2>
                <p className="text-sm text-muted">
                  Seats, permits, and status for every trip ahead.
                </p>
              </div>
              <Link href="/operator/expeditions" className={buttonClass("secondary", "sm")}>
                All expeditions
              </Link>
            </div>
            <ExpeditionTable
              rows={rows}
              tabs={[
                { key: "all", label: "All" },
                { key: "weekend", label: "This weekend" },
                { key: "action", label: "Needs action" },
              ]}
              emptyTitle="No upcoming expeditions"
              emptyText="Create one and it shows up here."
            />
          </Card>

          <div className="flex flex-col gap-6">
            <ActionQueue items={queue} />
            <RecentBookings bookings={recent} now={now} />
          </div>
        </div>
      </PageBody>
    </>
  );
}

function VerificationNotice({ operator }: { operator: Operator }) {
  const missing = DOCUMENTS.filter((d) => !operator[d.column]).length;
  const text = {
    pending: missing
      ? `Upload your registration documents (${missing} of ${DOCUMENTS.length} still missing) so AkyatPH can verify you. You can set up trips as drafts now; publishing unlocks once you're verified.`
      : "AkyatPH is checking your registration documents. You can set up trips as drafts now; publishing unlocks once you're verified.",
    rejected:
      "Your registration wasn't approved. Check your document numbers and uploads in Settings.",
    suspended: "Your operator account is suspended, so trips can't be published.",
  }[operator.verification_status as "pending" | "rejected" | "suspended"];
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-amber-border bg-amber-soft p-4 text-amber-text">
      <Hourglass className="size-5 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1 text-sm font-medium">{text}</p>
      {operator.verification_status !== "suspended" && (
        <Link
          href="/operator/settings#documents"
          className="shrink-0 text-sm font-semibold underline underline-offset-2"
        >
          Open Settings
        </Link>
      )}
    </div>
  );
}

function ActionQueue({ items }: { items: QueueItem[] }) {
  const urgent = items.filter((i) => i.urgent).length;
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-xl font-semibold">Action queue</h2>
        {urgent > 0 && <Pill tone="danger">{urgent} urgent</Pill>}
      </div>
      {items.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">Nothing needs you right now.</p>
      ) : (
        <ul className="flex flex-col gap-3 p-4">
          {items.slice(0, 6).map((item) => (
            <li
              key={item.key}
              className={`rounded-xl border-l-4 p-4 ${
                item.urgent ? "border-terracotta bg-orange-50" : "border-amber bg-amber-soft/50"
              }`}
            >
              <p
                className={`flex items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] uppercase ${
                  item.urgent ? "text-terracotta" : "text-amber-text"
                }`}
              >
                <item.icon className="size-3.5" aria-hidden />
                {item.eyebrow}
              </p>
              <p className="mt-1.5 font-semibold text-ink">{item.title}</p>
              <p className="mt-0.5 text-sm text-muted">{item.detail}</p>
              <Link
                href={item.href}
                className={`mt-3 ${buttonClass(item.urgent ? "accent" : "secondary", "sm")}`}
              >
                {item.cta}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RecentBookings({
  bookings,
  now,
}: {
  bookings: Awaited<ReturnType<typeof getRecentBookings>>;
  now: Date;
}) {
  return (
    <Card>
      <div className="flex items-center justify-between border-b border-line px-5 py-4">
        <h2 className="text-xl font-semibold">Live bookings</h2>
      </div>
      {bookings.length === 0 ? (
        <div className="p-4">
          <EmptyState title="No bookings yet">New bookings appear here as they happen.</EmptyState>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {bookings.map((b) => {
            const name = bookerName(b.participants);
            return (
              <li key={b.id}>
                <Link
                  href={`/operator/expeditions/${b.expeditions.id}#manifest`}
                  className="flex items-start gap-3 px-5 py-3.5 hover:bg-surface"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary">
                    {initials(name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-body">
                      <span className="font-semibold text-ink">{name}</span> booked{" "}
                      {plural(b.seats, "seat")}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {b.expeditions.title} · {peso(Number(b.total_php))}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-xs text-muted">{timeAgo(b.created_at, now)}</span>
                    <BookingPill status={b.status} />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <div className="border-b border-line bg-surface-elevated px-4 py-6 md:px-8">
        <Skeleton className="h-9 w-72" />
        <Skeleton className="mt-2 h-5 w-56" />
      </div>
      <PageBody className="flex flex-col gap-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40" />
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="h-96" />
          <Skeleton className="h-96" />
        </div>
      </PageBody>
    </>
  );
}
