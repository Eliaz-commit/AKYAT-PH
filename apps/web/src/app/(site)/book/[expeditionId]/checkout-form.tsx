"use client";

import Link from "next/link";
import { useState, useTransition, type ComponentProps, type ReactNode } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Info,
  MapPin,
  Minus,
  Plus,
  ShieldCheck,
  Timer,
} from "lucide-react";
import {
  HOLD_MINUTES,
  MAX_PARTY_SIZE,
  MEDICAL_RETENTION_DAYS,
  holdSeatsInputSchema,
} from "@akyatph/schemas";
import { DifficultyBadge } from "@/components/difficulty-badge";
import { TrailPhoto } from "@/components/trail-photo";
import { dateRange, meetingTime, peso, place, plural } from "@/lib/format";
import { holdSeats } from "../../bookings/actions";

type Hiker = {
  fullName: string;
  birthdate: string;
  phone: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
};

type HikerField = keyof Hiker;

// Plain wording for the schema's checks. Phone numbers keep the schema's own message.
const FIELD_MESSAGES: Record<string, string> = {
  fullName: "Enter their full name, as on their ID",
  birthdate: "Enter their birthdate",
  emergencyContactName: "Enter someone to call in an emergency",
};

const EMPTY_HIKER: Hiker = {
  fullName: "",
  birthdate: "",
  phone: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
};

export type CheckoutTrip = {
  id: string;
  title: string;
  start_date: string;
  end_date: string;
  seatsLeft: number;
  price: number;
  meeting_point: string | null;
  meeting_at: string | null;
  operator: string;
  trail: {
    slug: string;
    name: string;
    province: string;
    municipality: string | null;
    masl: number;
    difficulty: number;
    photo_path: string | null;
  };
};

const inputClass =
  "h-11 w-full rounded-lg border border-input bg-white px-3 text-body outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 aria-invalid:border-danger";

export function CheckoutForm({
  trip,
  booker,
  today,
}: {
  trip: CheckoutTrip;
  booker: Omit<Hiker, "birthdate">;
  today: string;
}) {
  const [party, setParty] = useState<Hiker[]>([{ ...EMPTY_HIKER, ...booker }]);
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<HikerField, string>>[]>([]);
  const [problem, setProblem] = useState<string>();
  const [pending, startTransition] = useTransition();

  const maxParty = Math.max(1, Math.min(trip.seatsLeft, MAX_PARTY_SIZE));
  const total = trip.price * party.length;

  const update = (index: number, field: HikerField, value: string) =>
    setParty(party.map((h, i) => (i === index ? { ...h, [field]: value } : h)));
  const resize = (count: number) =>
    setParty(
      count > party.length
        ? [...party, ...Array.from({ length: count - party.length }, () => EMPTY_HIKER)]
        : party.slice(0, count),
    );

  function submit() {
    setProblem(undefined);
    const input = {
      expeditionId: trip.id,
      consent,
      participants: party.map((h, i) => ({
        fullName: h.fullName,
        birthdate: h.birthdate,
        phone: h.phone.trim() || undefined,
        emergencyContactName: h.emergencyContactName,
        emergencyContactPhone: h.emergencyContactPhone,
        isBooker: i === 0,
      })),
    };
    const parsed = holdSeatsInputSchema.safeParse(input);
    if (!parsed.success) {
      const next: Partial<Record<HikerField, string>>[] = party.map(() => ({}));
      for (const issue of parsed.error.issues) {
        const [, index, field] = issue.path;
        if (typeof index === "number" && typeof field === "string" && next[index]) {
          next[index][field as HikerField] ??= FIELD_MESSAGES[field] ?? issue.message;
        } else if (issue.path[0] === "consent") {
          setProblem("Tick the consent box to book.");
        }
      }
      setErrors(next);
      if (next.some((e) => Object.keys(e).length)) setProblem("Some hiker details need fixing.");
      return;
    }
    setErrors([]);
    startTransition(async () => {
      const result = await holdSeats(parsed.data);
      if (result?.error) setProblem(result.error);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      noValidate
      className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_360px]"
    >
      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">
            Checkout · Step 1 of 2
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Who&apos;s climbing</h1>
          <p className="mt-1 text-muted">
            Parks check every hiker, so the permit needs each person&apos;s details.
          </p>
        </div>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-surface-elevated p-5">
          <div>
            <h2 className="text-lg font-semibold">Hikers in your party</h2>
            <p className="text-sm text-muted">
              {plural(trip.seatsLeft, "seat")} left · up to {MAX_PARTY_SIZE} per booking
            </p>
          </div>
          <div className="flex items-center gap-3" role="group" aria-label="Number of hikers">
            <button
              type="button"
              onClick={() => resize(party.length - 1)}
              disabled={party.length <= 1}
              aria-label="One fewer hiker"
              className="flex size-10 items-center justify-center rounded-full border-[1.5px] border-line-strong disabled:opacity-40"
            >
              <Minus className="size-4" aria-hidden />
            </button>
            <span className="w-8 text-center font-headline text-xl font-bold" aria-live="polite">
              {party.length}
            </span>
            <button
              type="button"
              onClick={() => resize(party.length + 1)}
              disabled={party.length >= maxParty}
              aria-label="One more hiker"
              className="flex size-10 items-center justify-center rounded-full border-[1.5px] border-line-strong disabled:opacity-40"
            >
              <Plus className="size-4" aria-hidden />
            </button>
          </div>
        </section>

        {party.map((hiker, i) => {
          const e = errors[i] ?? {};
          const field = (name: HikerField) =>
            ({
              id: `hiker-${i}-${name}`,
              value: hiker[name],
              onChange: (ev) => update(i, name, ev.target.value),
              "aria-invalid": e[name] ? true : undefined,
              "aria-describedby": e[name] ? `hiker-${i}-${name}-error` : undefined,
              className: inputClass,
            }) satisfies ComponentProps<"input">;
          return (
            <fieldset key={i} className="rounded-card border border-line bg-surface-elevated p-5">
              <div className="flex items-center justify-between gap-3">
                <legend className="font-headline text-lg font-semibold text-ink">
                  {i === 0 ? "You (booker)" : `Hiker ${i + 1}`}
                </legend>
                {i > 0 && (
                  <button
                    type="button"
                    onClick={() => setParty(party.filter((_, j) => j !== i))}
                    className="text-sm font-semibold text-terracotta hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Labeled
                  label="Full name (as on ID)"
                  htmlFor={`hiker-${i}-fullName`}
                  error={e.fullName}
                  className="sm:col-span-2"
                >
                  <input
                    {...field("fullName")}
                    autoComplete={i === 0 ? "name" : "off"}
                    maxLength={120}
                  />
                </Labeled>
                <Labeled label="Birthdate" htmlFor={`hiker-${i}-birthdate`} error={e.birthdate}>
                  <input {...field("birthdate")} type="date" max={today} />
                </Labeled>
                <Labeled
                  label="Mobile number (optional)"
                  htmlFor={`hiker-${i}-phone`}
                  error={e.phone}
                >
                  <input
                    {...field("phone")}
                    type="tel"
                    placeholder="09171234567"
                    autoComplete={i === 0 ? "tel" : "off"}
                  />
                </Labeled>
                <Labeled
                  label="Emergency contact"
                  htmlFor={`hiker-${i}-emergencyContactName`}
                  error={e.emergencyContactName}
                >
                  <input {...field("emergencyContactName")} maxLength={120} />
                </Labeled>
                <Labeled
                  label="Emergency contact number"
                  htmlFor={`hiker-${i}-emergencyContactPhone`}
                  error={e.emergencyContactPhone}
                >
                  <input {...field("emergencyContactPhone")} type="tel" placeholder="09171234567" />
                </Labeled>
              </div>
            </fieldset>
          );
        })}

        <label className="flex cursor-pointer gap-3 rounded-card border border-line bg-surface-elevated p-5 text-sm text-body">
          <input
            type="checkbox"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-primary"
          />
          <span>
            I agree that AkyatPH and {trip.operator} may use these hikers&apos; names, birthdates,
            contact details, and medical certificates to arrange this trip and its permits, under
            the Data Privacy Act (RA 10173). Medical files are deleted {MEDICAL_RETENTION_DAYS} days
            after the climb.{" "}
            <Link
              href="/privacy"
              target="_blank"
              className="font-semibold text-primary hover:underline"
            >
              Privacy notice
            </Link>
          </span>
        </label>
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
        <div className="overflow-hidden rounded-card border border-line bg-surface-elevated">
          <TrailPhoto trail={trip.trail} alt={trip.trail.name} sizes="360px" className="h-36">
            <span className="absolute bottom-3 left-3 rounded-full bg-[#012d1d]/80 px-2.5 py-1 text-xs font-bold text-white">
              ▲ {trip.trail.masl.toLocaleString("en-PH")} MASL
            </span>
          </TrailPhoto>
          <div className="flex flex-col gap-2 p-5">
            <p className="flex items-center gap-1.5 text-xs font-bold tracking-[0.06em] text-terracotta uppercase">
              <BadgeCheck className="size-3.5" aria-hidden />
              {trip.operator}
            </p>
            <h2 className="text-lg font-semibold">{trip.title}</h2>
            <p className="text-sm text-muted">{place(trip.trail)}</p>
            <DifficultyBadge level={trip.trail.difficulty} />
            <p className="mt-2 flex items-center gap-2 text-sm font-semibold text-ink">
              <CalendarDays className="size-4 text-primary" aria-hidden />
              {dateRange(trip.start_date, trip.end_date)}
            </p>
            {trip.meeting_point && (
              <p className="flex items-start gap-2 text-sm text-muted">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                Meet at {trip.meeting_point}
                {trip.meeting_at ? `, ${meetingTime(trip.meeting_at)}` : ""}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-card border border-line bg-surface-elevated p-5">
          <h2 className="font-semibold">Fare</h2>
          <div className="mt-3 flex justify-between text-sm">
            <span className="text-muted">
              {party.length} × {peso(trip.price)}
            </span>
            <span className="font-semibold text-ink">{peso(total)}</span>
          </div>
          <div className="mt-3 flex items-center justify-between rounded-xl bg-surface p-3">
            <span>
              <span className="block font-semibold text-ink">Total due</span>
              <span className="text-xs text-muted">All fees included</span>
            </span>
            <span className="font-headline text-2xl font-extrabold text-terracotta">
              {peso(total)}
            </span>
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted">
            <Timer className="size-4 text-primary" aria-hidden />
            Seats are held {HOLD_MINUTES} minutes while you pay.
          </p>
          {problem && (
            <p
              role="alert"
              className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-medium text-danger"
            >
              {problem}
            </p>
          )}
          <button
            type="submit"
            disabled={pending}
            className="mt-4 flex h-12 w-full items-center justify-center rounded-full bg-terracotta font-semibold text-white transition-colors hover:bg-terracotta-hover disabled:opacity-60"
          >
            {pending
              ? "Holding your seats…"
              : `Hold ${plural(party.length, "seat")} · ${peso(total)}`}
          </button>
        </div>

        <div className="flex gap-3 rounded-card bg-primary p-5 text-white">
          <ShieldCheck className="size-6 shrink-0 text-primary-soft" aria-hidden />
          <div>
            <p className="font-semibold">Permit guarantee</p>
            <p className="mt-0.5 text-sm text-white/85">
              If the park rejects the trip&apos;s permit, the trip is cancelled and you get a full
              refund.
            </p>
          </div>
        </div>
        <p className="flex items-start gap-2 text-xs text-muted">
          <Info className="size-4 shrink-0" aria-hidden />
          After you pay, upload each hiker&apos;s fit-to-climb medical certificate from your
          booking.
        </p>
      </aside>
    </form>
  );
}

function Labeled({
  label,
  htmlFor,
  error,
  className = "",
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={htmlFor} className="text-sm font-semibold text-body">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${htmlFor}-error`} className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
