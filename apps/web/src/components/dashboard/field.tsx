import type { ReactNode } from "react";

export const inputClass =
  "h-11 w-full rounded-lg border border-input bg-white px-3 text-body outline-none focus:border-primary focus:ring-3 focus:ring-primary/15 aria-invalid:border-danger disabled:bg-surface-sunken";

/** A labelled control with its hint and errors wired up for screen readers. */
export function Field({
  label,
  name,
  hint,
  errors,
  children,
  className = "",
}: {
  label: string;
  name: string;
  hint?: ReactNode;
  errors?: string[];
  /** A custom control; it must use id={`field-${name}`}. Defaults to a text input. */
  children?: ReactNode;
  className?: string;
}) {
  const id = `field-${name}`;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-semibold text-body">
        {label}
      </label>
      {children}
      {hint && !errors && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {errors && (
        <p id={`${id}-error`} className="text-xs text-danger">
          {errors.join(" ")}
        </p>
      )}
    </div>
  );
}

/** Props that tie an input to its Field's label, hint, and errors. */
export function fieldInput(
  name: string,
  errors?: string[],
  hint?: boolean,
): { id: string; name: string; "aria-invalid"?: true; "aria-describedby"?: string } {
  const id = `field-${name}`;
  return {
    id,
    name,
    "aria-invalid": errors ? true : undefined,
    "aria-describedby": errors ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
}

export function FormMessage({ error, message }: { error?: string; message?: string }) {
  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm font-medium text-danger">
        {error}
      </p>
    );
  }
  if (message) {
    return (
      <p role="status" className="rounded-lg bg-primary-soft p-3 text-sm font-medium text-primary">
        {message}
      </p>
    );
  }
  return null;
}
