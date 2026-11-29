import type { ComponentProps, ReactNode } from "react";

/** A labelled input with its field errors underneath, for the sign-in and reset forms. */
export function Field({
  label,
  labelAction,
  hint,
  errors,
  ...input
}: ComponentProps<"input"> & {
  label: string;
  labelAction?: ReactNode;
  hint?: string;
  name: string;
  errors?: string[];
}) {
  const id = `field-${input.name}`;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const hasErrors = Boolean(errors?.length);
  const describedBy = hasErrors ? errorId : hint ? hintId : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3 text-sm">
        <label htmlFor={id} className="font-semibold text-body">
          {label}
        </label>
        {labelAction}
      </div>
      <input
        id={id}
        {...input}
        required={input.required ?? true}
        aria-invalid={hasErrors || undefined}
        aria-describedby={describedBy}
        className={`h-12 rounded-xl border bg-surface-elevated px-4 text-base text-body outline-2 outline-transparent transition-[background-color,border-color] placeholder:text-muted hover:bg-surface-sunken/55 focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-primary focus-visible:outline-offset-1 disabled:cursor-not-allowed disabled:opacity-55 ${
          hasErrors ? "border-danger" : "border-input"
        }`}
      />
      <div className="min-h-4 text-xs leading-4" aria-live="polite">
        {hasErrors ? (
          <p id={errorId} className="font-medium text-danger">
            {errors?.join(" ")}
          </p>
        ) : hint ? (
          <p id={hintId} className="text-muted">
            {hint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
