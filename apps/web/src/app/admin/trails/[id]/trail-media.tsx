"use client";

import { useRef, useState, useTransition, type ReactNode } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Plus, Trash, X } from "lucide-react";
import { WAYPOINT_KINDS, type WaypointInput, type WaypointKind } from "@akyatph/schemas";
import { FormMessage, inputClass } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import { TrailPhoto } from "@/components/trail-photo";
import { WAYPOINT_LABEL } from "@/lib/itinerary";
import { getBrowserClient } from "@/lib/supabase/client";
import type { FormState } from "../../../operator/actions";
import { saveWaypoints, setTrailPhoto } from "../../actions";

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // the trail-photos bucket's limit

/** Uploads a cover photo to the public trail-photos bucket at <trail_id>/<random>.<ext>. */
export function PhotoUploader({
  trailId,
  slug,
  photoPath,
  name,
}: {
  trailId: string;
  slug: string;
  photoPath: string | null;
  name: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});

  function upload(file: File) {
    const extension = PHOTO_TYPES[file.type];
    if (!extension) return setResult({ error: "Choose a JPG, PNG, or WebP photo." });
    if (file.size > MAX_PHOTO_BYTES) return setResult({ error: "Choose a photo under 10 MB." });
    const path = `${trailId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
    startTransition(async () => {
      const { error } = await getBrowserClient()
        .storage.from("trail-photos")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) return setResult({ error: "The photo didn't upload. Try again." });
      setResult(await setTrailPhoto(trailId, path));
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <TrailPhoto
        trail={{ slug, photo_path: photoPath }}
        alt={name}
        sizes="360px"
        className="h-44 rounded-xl"
      />
      <p className="text-xs text-muted">
        {photoPath
          ? "Your uploaded photo."
          : "No photo uploaded. The seeded trails use the photos from the designs; others show a gradient."}
      </p>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => input.current?.click()}
          className={buttonClass("secondary", "sm")}
        >
          <ImagePlus className="size-4" aria-hidden />
          {pending ? "Uploading…" : photoPath ? "Replace photo" : "Upload photo"}
        </button>
        {photoPath && (
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              startTransition(async () => setResult(await setTrailPhoto(trailId, null)))
            }
            className={buttonClass("ghost", "sm")}
          >
            <Trash className="size-4" aria-hidden />
            Remove
          </button>
        )}
      </div>
      <FormMessage error={result.error} />
    </div>
  );
}

type Row = { kind: WaypointKind; name: string; elevationM: string; kmFromStart: string };

/** The stops along the trail, in order from the jump-off. Saved as a whole list. */
export function WaypointsEditor({
  trailId,
  waypoints,
}: {
  trailId: string;
  waypoints: WaypointInput[];
}) {
  const [rows, setRows] = useState<Row[]>(
    waypoints.map((w) => ({
      kind: w.kind,
      name: w.name,
      elevationM: w.elevationM === null ? "" : String(w.elevationM),
      kmFromStart: w.kmFromStart === null ? "" : String(w.kmFromStart),
    })),
  );
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});

  const update = (i: number, patch: Partial<Row>) =>
    setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i: number, by: -1 | 1) => {
    const next = [...rows];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setRows(next);
  };

  function save() {
    startTransition(async () => {
      setResult(
        await saveWaypoints(
          trailId,
          rows.map((r) => ({
            kind: r.kind,
            name: r.name,
            elevationM: r.elevationM === "" ? null : Number(r.elevationM),
            kmFromStart: r.kmFromStart === "" ? null : Number(r.kmFromStart),
          })),
        ),
      );
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {rows.length === 0 && (
        <p className="text-sm text-muted">No stops yet. Add the jump-off first.</p>
      )}
      <ol className="flex flex-col gap-3">
        {rows.map((r, i) => (
          <li key={i} className="flex flex-col gap-2 rounded-xl border border-line p-3">
            <div className="flex gap-2">
              <label className="sr-only" htmlFor={`stop-${i}-kind`}>
                Kind
              </label>
              <select
                id={`stop-${i}-kind`}
                value={r.kind}
                onChange={(e) => update(i, { kind: e.target.value as WaypointKind })}
                className={`${inputClass} h-10 w-40 text-sm`}
              >
                {WAYPOINT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {WAYPOINT_LABEL[k]}
                  </option>
                ))}
              </select>
              <label className="sr-only" htmlFor={`stop-${i}-name`}>
                Name
              </label>
              <input
                id={`stop-${i}-name`}
                value={r.name}
                onChange={(e) => update(i, { name: e.target.value })}
                placeholder="Camp 2 (grassland)"
                className={`${inputClass} h-10 text-sm`}
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  value={r.elevationM}
                  onChange={(e) => update(i, { elevationM: e.target.value })}
                  type="number"
                  min={0}
                  max={3500}
                  className={`${inputClass} h-9 w-24 text-sm`}
                />
                m
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                <input
                  value={r.kmFromStart}
                  onChange={(e) => update(i, { kmFromStart: e.target.value })}
                  type="number"
                  min={0}
                  step="0.1"
                  className={`${inputClass} h-9 w-24 text-sm`}
                />
                km in
              </label>
              <span className="ml-auto flex gap-1">
                <IconButton
                  label={`Move stop ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </IconButton>
                <IconButton
                  label={`Move stop ${i + 1} down`}
                  disabled={i === rows.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </IconButton>
                <IconButton
                  label={`Remove stop ${i + 1}`}
                  onClick={() => setRows(rows.filter((_, j) => j !== i))}
                >
                  <X className="size-4" aria-hidden />
                </IconButton>
              </span>
            </div>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() =>
            setRows([
              ...rows,
              {
                kind: rows.length ? "camp" : "jump_off",
                name: "",
                elevationM: "",
                kmFromStart: "",
              },
            ])
          }
          disabled={rows.length >= 40}
          className={buttonClass("secondary", "sm")}
        >
          <Plus className="size-4" aria-hidden />
          Add a stop
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={save}
          className={buttonClass("primary", "sm")}
        >
          {pending ? "Saving…" : "Save stops"}
        </button>
      </div>
      <FormMessage error={result.error} message={result.message} />
    </div>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="rounded-lg p-1.5 text-muted hover:bg-surface-sunken hover:text-body disabled:opacity-30"
    >
      {children}
    </button>
  );
}
