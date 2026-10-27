"use client";

import { useActionState, useState, type ReactNode } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Check,
  ListChecks,
  Lock,
  MapPin,
  Mountain,
  Plus,
  Route,
  X,
} from "lucide-react";
import type { ItineraryStep } from "@akyatph/schemas";
import { DifficultyBadge } from "@/components/difficulty-badge";
import {
  ElevationProfile,
  profileStats,
  type ProfilePoint,
  type ProfileStop,
} from "@/components/elevation-profile";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { Card, Eyebrow, Meter, buttonClass } from "@/components/dashboard/ui";
import { addDays, dateRange, peso, tripLength } from "@/lib/format";
import type { FormState } from "../actions";

export type TrailOption = {
  id: string;
  name: string;
  masl: number;
  difficulty: number;
  typicalDays: number;
  place: string;
  profile: ProfilePoint[];
  stops: ProfileStop[];
};

export type ExpeditionDefaults = {
  trailId: string;
  title: string;
  startDate: string;
  endDate: string;
  capacity: string;
  minParticipants: string;
  pricePhp: string;
  meetingPoint: string;
  /** datetime-local value in Manila time. */
  meetingAt: string;
  /** datetime-local value in Manila time; empty means 8:00 PM on the last day. */
  returnBy: string;
  inclusions: string[];
  itinerary: ItineraryStep[];
};

const EMPTY: ExpeditionDefaults = {
  trailId: "",
  title: "",
  startDate: "",
  endDate: "",
  capacity: "12",
  minParticipants: "1",
  pricePhp: "",
  meetingPoint: "",
  meetingAt: "",
  returnBy: "",
  inclusions: [],
  itinerary: [],
};

const SUGGESTED_INCLUSIONS = [
  "Accredited guide",
  "Environmental and permit fees",
  "Round-trip van from Manila",
  "Meals during the climb",
  "Campsite or homestay",
];

export function ExpeditionForm({
  action,
  trails,
  defaults,
  editing,
  verified,
  operatorName,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  trails: TrailOption[];
  defaults?: ExpeditionDefaults;
  /** Editing an existing draft: the trail is fixed once the expedition exists. */
  editing: boolean;
  verified: boolean;
  operatorName: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [v, setV] = useState<ExpeditionDefaults>(defaults ?? EMPTY);
  const [titleTouched, setTitleTouched] = useState(Boolean(defaults?.title));
  const [endTouched, setEndTouched] = useState(Boolean(defaults?.endDate));
  const [newInclusion, setNewInclusion] = useState("");
  const e = state.fieldErrors ?? {};

  const trail = trails.find((t) => t.id === v.trailId);
  const set = <K extends keyof ExpeditionDefaults>(key: K, value: ExpeditionDefaults[K]) =>
    setV((old) => ({ ...old, [key]: value }));

  // A trail's usual length sets the end date until the operator picks one.
  const endFor = (start: string, t = trail) =>
    start && t ? addDays(start, Math.max(1, t.typicalDays) - 1) : "";

  function chooseTrail(id: string) {
    const t = trails.find((x) => x.id === id);
    setV((old) => ({
      ...old,
      trailId: id,
      title: titleTouched || !t ? old.title : t.name,
      endDate: endTouched ? old.endDate : endFor(old.startDate, t),
    }));
  }

  function addInclusion(text: string) {
    const item = text.trim();
    if (!item || v.inclusions.includes(item) || v.inclusions.length >= 20) return;
    set("inclusions", [...v.inclusions, item]);
    setNewInclusion("");
  }

  function updateStep(i: number, patch: Partial<ItineraryStep>) {
    set(
      "itinerary",
      v.itinerary.map((s, j) => (j === i ? { ...s, ...patch } : s)),
    );
  }

  const capacity = Number(v.capacity) || 0;
  const price = Number(v.pricePhp);
  const checklist = [
    { label: "Trail chosen", done: Boolean(trail) },
    { label: "Dates set", done: Boolean(v.startDate && v.endDate && v.endDate >= v.startDate) },
    { label: "Seats and price", done: capacity > 0 && v.pricePhp !== "" && price >= 0 },
    { label: "Meeting point and time", done: Boolean(v.meetingPoint.trim() && v.meetingAt) },
    { label: "Itinerary", done: v.itinerary.some((s) => s.activity.trim()) },
  ];
  const ready = checklist.slice(0, 3).every((c) => c.done);
  const done = checklist.filter((c) => c.done).length;
  const steps = v.itinerary.filter((s) => s.activity.trim());
  const days = v.startDate && v.endDate ? tripLength(v.startDate, v.endDate) : null;

  return (
    <form action={formAction} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <input type="hidden" name="inclusions" value={JSON.stringify(v.inclusions)} />
      <input type="hidden" name="itinerary" value={JSON.stringify(steps)} />
      {editing && <input type="hidden" name="trailId" value={v.trailId} />}

      <div className="flex min-w-0 flex-col gap-6">
        <Section
          icon={<Mountain className="size-5" />}
          title="Trail"
          description="Pick the route. Heights and difficulty come from AkyatPH's trail data."
          step={1}
        >
          <Field label="Mountain and route" name="trailId" errors={e.trailId}>
            <select
              {...fieldInput("trailId", e.trailId)}
              name={editing ? undefined : "trailId"}
              value={v.trailId}
              onChange={(ev) => chooseTrail(ev.target.value)}
              disabled={editing}
              required
              className={inputClass}
            >
              <option value="">Choose a trail…</option>
              {trails.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} · {t.place}
                </option>
              ))}
            </select>
          </Field>
          {editing && (
            <p className="text-xs text-muted">
              The trail can&apos;t change once the expedition exists. Delete the draft to start
              over.
            </p>
          )}
          {trail && (
            <>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full border border-amber-border bg-amber-soft px-3 py-1 text-xs font-bold text-amber-text">
                  ▲ {trail.masl.toLocaleString("en-PH")} MASL
                </span>
                <DifficultyBadge level={trail.difficulty} />
                <span className="rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-body">
                  Usually {trail.typicalDays === 1 ? "a day hike" : `${trail.typicalDays} days`}
                </span>
              </div>
              {trail.profile.length > 0 && (
                <ElevationProfile points={trail.profile} stops={trail.stops} />
              )}
            </>
          )}
          <Field
            label="Expedition title"
            name="title"
            errors={e.title}
            hint="What hikers see in Discover, like “Mt. Pulag via Ambangeg”."
          >
            <input
              {...fieldInput("title", e.title, true)}
              value={v.title}
              onChange={(ev) => {
                setTitleTouched(true);
                set("title", ev.target.value);
              }}
              required
              maxLength={140}
              className={inputClass}
            />
          </Field>
        </Section>

        <Section
          icon={<CalendarDays className="size-5" />}
          title="Schedule and seats"
          description="Seats can't be overbooked: AkyatPH holds them while hikers pay."
          step={2}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Start date" name="startDate" errors={e.startDate}>
              <input
                {...fieldInput("startDate", e.startDate)}
                type="date"
                value={v.startDate}
                onChange={(ev) => {
                  const start = ev.target.value;
                  setV((old) => ({
                    ...old,
                    startDate: start,
                    endDate: endTouched ? old.endDate : endFor(start),
                  }));
                }}
                required
                className={inputClass}
              />
            </Field>
            <Field label="End date" name="endDate" errors={e.endDate}>
              <input
                {...fieldInput("endDate", e.endDate)}
                type="date"
                value={v.endDate}
                min={v.startDate || undefined}
                onChange={(ev) => {
                  setEndTouched(true);
                  set("endDate", ev.target.value);
                }}
                required
                className={inputClass}
              />
            </Field>
            <Field label="Seats" name="capacity" errors={e.capacity}>
              <input
                {...fieldInput("capacity", e.capacity)}
                type="number"
                inputMode="numeric"
                min={1}
                max={200}
                value={v.capacity}
                onChange={(ev) => set("capacity", ev.target.value)}
                required
                className={inputClass}
              />
            </Field>
            <Field
              label="Minimum to run"
              name="minParticipants"
              errors={e.minParticipants}
              hint="The fewest hikers you'll go with."
            >
              <input
                {...fieldInput("minParticipants", e.minParticipants, true)}
                type="number"
                inputMode="numeric"
                min={1}
                max={capacity || 200}
                value={v.minParticipants}
                onChange={(ev) => set("minParticipants", ev.target.value)}
                required
                className={inputClass}
              />
            </Field>
            <Field
              label="Price per hiker (₱)"
              name="pricePhp"
              errors={e.pricePhp}
              hint="The full price hikers pay. AkyatPH's commission comes out of it, not on top."
              className="sm:col-span-2"
            >
              <input
                {...fieldInput("pricePhp", e.pricePhp, true)}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
                placeholder="5500"
                value={v.pricePhp}
                onChange={(ev) => set("pricePhp", ev.target.value)}
                required
                className={inputClass}
              />
            </Field>
          </div>
        </Section>

        <Section
          icon={<MapPin className="size-5" />}
          title="Meeting point"
          description="Where and when the group meets before the jump-off."
          step={3}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Place" name="meetingPoint" errors={e.meetingPoint}>
              <input
                {...fieldInput("meetingPoint", e.meetingPoint)}
                value={v.meetingPoint}
                onChange={(ev) => set("meetingPoint", ev.target.value)}
                placeholder="Jollibee Cubao, Aurora Blvd."
                maxLength={200}
                className={inputClass}
              />
            </Field>
            <Field label="Date and time (Manila)" name="meetingAt" errors={e.meetingAt}>
              <input
                {...fieldInput("meetingAt", e.meetingAt)}
                type="datetime-local"
                value={v.meetingAt}
                onChange={(ev) => set("meetingAt", ev.target.value)}
                className={inputClass}
              />
            </Field>
            <Field
              label="Back down by (Manila)"
              name="returnBy"
              errors={e.returnBy}
              hint="Two hours past this with no check-out, your team, the guide, and AkyatPH are alerted. Empty: 8:00 PM on the last day."
            >
              <input
                {...fieldInput("returnBy", e.returnBy)}
                type="datetime-local"
                value={v.returnBy}
                onChange={(ev) => set("returnBy", ev.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
        </Section>

        <Section
          icon={<Route className="size-5" />}
          title="Itinerary"
          description="The plan hikers see on the trip page, hour by hour."
          step={4}
        >
          {e.itinerary && <p className="text-xs text-danger">{e.itinerary.join(" ")}</p>}
          {v.itinerary.length > 0 && (
            <ol className="flex flex-col gap-3">
              {v.itinerary.map((s, i) => (
                <li key={i} className="grid grid-cols-[72px_96px_minmax(0,1fr)_auto] gap-2">
                  <label className="sr-only" htmlFor={`step-${i}-day`}>
                    Day
                  </label>
                  <select
                    id={`step-${i}-day`}
                    value={s.day}
                    onChange={(ev) => updateStep(i, { day: Number(ev.target.value) })}
                    className={inputClass}
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                      <option key={d} value={d}>
                        Day {d}
                      </option>
                    ))}
                  </select>
                  <label className="sr-only" htmlFor={`step-${i}-time`}>
                    Time
                  </label>
                  <input
                    id={`step-${i}-time`}
                    type="time"
                    value={s.time}
                    onChange={(ev) => updateStep(i, { time: ev.target.value })}
                    className={inputClass}
                  />
                  <label className="sr-only" htmlFor={`step-${i}-activity`}>
                    Activity
                  </label>
                  <input
                    id={`step-${i}-activity`}
                    value={s.activity}
                    onChange={(ev) => updateStep(i, { activity: ev.target.value })}
                    placeholder="Arrive at the ranger station"
                    maxLength={160}
                    className={inputClass}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      set(
                        "itinerary",
                        v.itinerary.filter((_, j) => j !== i),
                      )
                    }
                    className="rounded-lg px-2 text-muted hover:bg-surface-sunken hover:text-danger"
                    aria-label={`Remove step ${i + 1}`}
                  >
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ol>
          )}
          <div>
            <button
              type="button"
              onClick={() => {
                const last = v.itinerary.at(-1);
                set("itinerary", [
                  ...v.itinerary,
                  { day: last?.day ?? 1, time: last?.time ?? "04:00", activity: "" },
                ]);
              }}
              disabled={v.itinerary.length >= 40}
              className={buttonClass("secondary", "sm")}
            >
              <Plus className="size-4" aria-hidden />
              Add a step
            </button>
          </div>
        </Section>

        <Section
          icon={<ListChecks className="size-5" />}
          title="What's included"
          description="Shown as a checklist on the trip page."
          step={5}
        >
          {v.inclusions.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {v.inclusions.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-1.5 rounded-full bg-primary-soft py-1 pr-1.5 pl-3 text-sm font-semibold text-primary"
                >
                  {item}
                  <button
                    type="button"
                    onClick={() =>
                      set(
                        "inclusions",
                        v.inclusions.filter((x) => x !== item),
                      )
                    }
                    className="rounded-full p-0.5 hover:bg-primary/10"
                    aria-label={`Remove ${item}`}
                  >
                    <X className="size-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <label htmlFor="new-inclusion" className="sr-only">
              Add an inclusion
            </label>
            <input
              id="new-inclusion"
              value={newInclusion}
              onChange={(ev) => setNewInclusion(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === "Enter") {
                  ev.preventDefault();
                  addInclusion(newInclusion);
                }
              }}
              placeholder="Add an item, like “Porter for shared gear”"
              maxLength={80}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => addInclusion(newInclusion)}
              className={buttonClass("secondary")}
            >
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_INCLUSIONS.filter((s) => !v.inclusions.includes(s)).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => addInclusion(s)}
                className="rounded-full border border-dashed border-line-strong px-3 py-1 text-xs font-semibold text-muted hover:border-primary hover:text-primary"
              >
                + {s}
              </button>
            ))}
          </div>
        </Section>
      </div>

      <aside className="flex flex-col gap-4 lg:sticky lg:top-6 lg:self-start">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <Eyebrow>Hiker preview</Eyebrow>
            <span className="text-xs font-semibold text-muted">How it shows in Discover</span>
          </div>
          <div className="relative h-36 bg-gradient-to-br from-primary via-primary-hover to-[#40916c] p-3 text-white">
            <div className="flex justify-between gap-2">
              {trail && (
                <span className="rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-terracotta">
                  ▲ {trail.masl.toLocaleString("en-PH")} MASL
                </span>
              )}
              {trail && <DifficultyBadge level={trail.difficulty} />}
            </div>
            <Mountain className="absolute right-4 bottom-3 size-16 text-white/15" aria-hidden />
            <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
              <span className="text-sm font-semibold">
                {v.startDate && v.endDate ? dateRange(v.startDate, v.endDate) : "Pick dates"}
              </span>
              {capacity > 0 && (
                <span className="rounded-full bg-primary-active/80 px-2.5 py-1 text-xs font-bold">
                  {capacity} seats open
                </span>
              )}
            </div>
          </div>
          <div className="p-4">
            <div className="flex items-start justify-between gap-3">
              <p className="font-headline text-lg leading-snug font-bold text-ink">
                {v.title || trail?.name || "Your expedition"}
              </p>
              <p className="shrink-0 text-right">
                <span className="block font-headline text-lg font-bold text-ink">
                  {v.pricePhp !== "" && price >= 0 ? peso(price) : "₱—"}
                </span>
                <span className="text-xs text-muted">per hiker</span>
              </p>
            </div>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted">
              <MapPin className="size-3.5" aria-hidden />
              {trail?.place ?? "Choose a trail"}
            </p>
            <dl className="mt-4 grid grid-cols-3 gap-2 border-y border-line py-3 text-center">
              <div>
                <dt className="text-[10px] font-bold tracking-[0.06em] text-muted uppercase">
                  Length
                </dt>
                <dd className="text-sm font-semibold text-ink">{days ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold tracking-[0.06em] text-muted uppercase">
                  Distance
                </dt>
                <dd className="text-sm font-semibold text-ink">
                  {trail?.profile.length ? `${profileStats(trail.profile).km.toFixed(1)} km` : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-bold tracking-[0.06em] text-muted uppercase">
                  Permits
                </dt>
                <dd className="text-sm font-semibold text-ink">Tracked</dd>
              </div>
            </dl>
            <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-ink">
              {operatorName}
              {verified && <BadgeCheck className="size-4 text-primary" aria-label="Verified" />}
            </p>
          </div>
        </Card>

        {!verified && (
          <div className="flex gap-3 rounded-card border border-amber-border bg-amber-soft p-4 text-amber-text">
            <Lock className="mt-0.5 size-5 shrink-0" aria-hidden />
            <div>
              <p className="font-semibold">Publishing unlocks after AkyatPH verifies you</p>
              <p className="mt-1 text-sm">
                We&apos;re checking your registration documents. Save complete drafts in the
                meantime.
              </p>
            </div>
          </div>
        )}

        <Card className="p-4">
          <div className="flex items-center justify-between text-sm font-semibold text-ink">
            <span>
              Checklist: {done} of {checklist.length}
            </span>
            <span>{Math.round((done / checklist.length) * 100)}%</span>
          </div>
          <div className="mt-2">
            <Meter value={done} max={checklist.length} />
          </div>
          <ul className="mt-3 flex flex-col gap-1.5 text-sm">
            {checklist.map((c) => (
              <li
                key={c.label}
                className={`flex items-center gap-2 ${c.done ? "text-body" : "text-muted"}`}
              >
                <span
                  className={`flex size-4 items-center justify-center rounded-full ${
                    c.done ? "bg-primary text-white" : "border border-line-strong"
                  }`}
                >
                  {c.done && <Check className="size-3" aria-hidden />}
                </span>
                {c.label}
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <FormMessage error={state.error} />
          </div>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="submit"
              name="intent"
              value="publish"
              disabled={pending || !verified || !ready}
              className={buttonClass("primary")}
              title={!verified ? "Publishing unlocks once AkyatPH verifies you" : undefined}
            >
              {!verified && <Lock className="size-4" aria-hidden />}
              Publish expedition
            </button>
            <button
              type="submit"
              name="intent"
              value="draft"
              disabled={pending}
              className={buttonClass("secondary")}
            >
              {pending ? "Saving…" : "Save draft"}
            </button>
          </div>
        </Card>
      </aside>
    </form>
  );
}

function Section({
  icon,
  title,
  description,
  step,
  children,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  step: number;
  children: ReactNode;
}) {
  return (
    <Card className="p-5 md:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
        <span className="text-[11px] font-bold tracking-[0.08em] text-muted uppercase">
          Step {step} of 5
        </span>
      </div>
      <div className="flex flex-col gap-5">{children}</div>
    </Card>
  );
}
