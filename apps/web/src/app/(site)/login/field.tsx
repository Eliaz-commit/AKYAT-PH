import type { ComponentProps } from "react";

/** A labelled input with its field errors underneath, for the sign-in and reset forms. */
export function Field({
  label,
  errors,
  ...input
}: ComponentProps<"input"> & { label: string; name: string; errors?: string[] }) {
  const id = `field-${input.name}`;
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-body">
        {label}
      </label>
      <input
        id={id}
        required
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? errorId : undefined}
        className="h-11 rounded-lg border border-input bg-white px-3 text-body outline-none focus:border-primary focus:ring-3 focus:ring-primary/15"
        {...input}
      />
      {errors && (
        <p id={errorId} className="text-xs text-danger">
          {errors.join(" ")}
        </p>
      )}
    </div>
  );
}
