"use client";

import { useActionState, useState } from "react";
import { TRAIL_REGIONS, TRAIL_STATUSES } from "@akyatph/schemas";
import { Field, FormMessage, fieldInput, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import type { FormState } from "../../operator/actions";

export type TrailDefaults = {
  name: string;
  slug: string;
  mountain: string;
  region: string;
  province: string;
  municipality: string;
  masl: string;
  difficulty: string;
  trailClass: string;
  typicalDays: string;
  hoursToSummit: string;
  summary: string;
  sourceUrl: string;
  status: (typeof TRAIL_STATUSES)[number];
  isPublished: boolean;
};

export const EMPTY_TRAIL: TrailDefaults = {
  name: "",
  slug: "",
  mountain: "",
  region: "",
  province: "",
  municipality: "",
  masl: "",
  difficulty: "3",
  trailClass: "",
  typicalDays: "1",
  hoursToSummit: "",
  summary: "",
  sourceUrl: "",
  status: "open",
  isPublished: false,
};

const STATUS_LABEL = { open: "Open", restricted: "Restricted", closed: "Closed" } as const;

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function TrailForm({
  action,
  defaults,
  creating,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  defaults: TrailDefaults;
  creating: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [slug, setSlug] = useState(defaults.slug);
  const [slugTouched, setSlugTouched] = useState(!creating);
  const e = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="flex flex-col gap-5">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Trail name" name="name" errors={e.name} hint="Like “Mt. Pulag via Ambangeg”.">
          <input
            {...fieldInput("name", e.name, true)}
            defaultValue={defaults.name}
            required
            maxLength={120}
            onChange={(ev) => {
              if (!slugTouched) setSlug(slugify(ev.target.value));
            }}
            className={inputClass}
          />
        </Field>
        <Field
          label="Web address"
          name="slug"
          errors={e.slug}
          hint={`akyatph…/trails/${slug || "…"}`}
        >
          <input
            {...fieldInput("slug", e.slug, true)}
            value={slug}
            onChange={(ev) => {
              setSlugTouched(true);
              setSlug(ev.target.value);
            }}
            required
            maxLength={80}
            className={`${inputClass} font-mono text-sm`}
          />
        </Field>
        <Field label="Mountain" name="mountain" errors={e.mountain}>
          <input
            {...fieldInput("mountain", e.mountain)}
            defaultValue={defaults.mountain}
            required
            className={inputClass}
          />
        </Field>
        <Field label="Region" name="region" errors={e.region}>
          <input
            {...fieldInput("region", e.region)}
            defaultValue={defaults.region}
            list="trail-regions"
            required
            className={inputClass}
          />
          <datalist id="trail-regions">
            {TRAIL_REGIONS.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
        </Field>
        <Field label="Province" name="province" errors={e.province}>
          <input
            {...fieldInput("province", e.province)}
            defaultValue={defaults.province}
            required
            className={inputClass}
          />
        </Field>
        <Field label="Town or city" name="municipality" errors={e.municipality}>
          <input
            {...fieldInput("municipality", e.municipality)}
            defaultValue={defaults.municipality}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Summit (MASL)" name="masl" errors={e.masl}>
          <input
            {...fieldInput("masl", e.masl)}
            defaultValue={defaults.masl}
            type="number"
            min={1}
            max={3500}
            required
            className={inputClass}
          />
        </Field>
        <Field label="Difficulty (1–9)" name="difficulty" errors={e.difficulty}>
          <select
            {...fieldInput("difficulty", e.difficulty)}
            defaultValue={defaults.difficulty}
            className={inputClass}
          >
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
              <option key={d} value={d}>
                {d}/9 · {d <= 3 ? "Minor" : d <= 6 ? "Moderate" : "Major"}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Usual length (days)" name="typicalDays" errors={e.typicalDays}>
          <input
            {...fieldInput("typicalDays", e.typicalDays)}
            defaultValue={defaults.typicalDays}
            type="number"
            min={1}
            max={7}
            required
            className={inputClass}
          />
        </Field>
        <Field
          label="Hours to summit"
          name="hoursToSummit"
          errors={e.hoursToSummit}
          hint="Like “4–6”."
        >
          <input
            {...fieldInput("hoursToSummit", e.hoursToSummit, true)}
            defaultValue={defaults.hoursToSummit}
            maxLength={20}
            className={inputClass}
          />
        </Field>
        <Field label="Trail class" name="trailClass" errors={e.trailClass} hint="Like “1–3”.">
          <input
            {...fieldInput("trailClass", e.trailClass, true)}
            defaultValue={defaults.trailClass}
            maxLength={20}
            className={inputClass}
          />
        </Field>
        <Field label="Status" name="status" errors={e.status}>
          <select
            {...fieldInput("status", e.status)}
            defaultValue={defaults.status}
            className={inputClass}
          >
            {TRAIL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <Field
        label="Summary"
        name="summary"
        errors={e.summary}
        hint="Two or three sentences hikers read first."
      >
        <textarea
          id="field-summary"
          name="summary"
          defaultValue={defaults.summary}
          rows={4}
          maxLength={1200}
          aria-invalid={e.summary ? true : undefined}
          className={`${inputClass} h-auto py-2`}
        />
      </Field>
      <Field
        label="Source link"
        name="sourceUrl"
        errors={e.sourceUrl}
        hint="Where the trail facts come from."
      >
        <input
          {...fieldInput("sourceUrl", e.sourceUrl, true)}
          defaultValue={defaults.sourceUrl}
          type="url"
          placeholder="https://www.pinoymountaineer.com/…"
          className={inputClass}
        />
      </Field>

      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-line p-4">
        <input
          type="checkbox"
          name="isPublished"
          defaultChecked={defaults.isPublished}
          className="mt-0.5 size-5 accent-primary"
        />
        <span>
          <span className="block font-semibold text-ink">Published</span>
          <span className="text-sm text-muted">
            Hikers see published trails, and operators can set up trips on them.
          </span>
        </span>
      </label>

      <FormMessage error={state.error} message={state.message} />
      <div>
        <button type="submit" disabled={pending} className={buttonClass("primary")}>
          {pending ? "Saving…" : creating ? "Create trail" : "Save changes"}
        </button>
      </div>
    </form>
  );
}
