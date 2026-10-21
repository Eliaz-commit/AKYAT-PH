import type { ComponentProps, ReactNode } from "react";

// Building blocks for the operator and admin dashboards, styled to the Stitch operator screens.

export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return (
    <section
      className={`rounded-card border border-line bg-surface-elevated ${className}`}
      {...props}
    />
  );
}

export type Tone = "success" | "warning" | "danger" | "neutral" | "info";

const PILL_TONES: Record<Tone, string> = {
  success: "bg-primary-soft text-primary",
  warning: "bg-amber-soft text-amber-text",
  danger: "bg-red-50 text-danger",
  neutral: "bg-surface-sunken text-muted",
  info: "bg-sky-50 text-sky-800",
};

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tracking-[0.04em] whitespace-nowrap uppercase ${PILL_TONES[tone]}`}
    >
      {children}
    </span>
  );
}

const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const BUTTON_VARIANTS = {
  primary: "bg-primary text-white hover:bg-primary-hover",
  accent: "bg-terracotta text-white hover:bg-terracotta-hover",
  secondary:
    "border-[1.5px] border-line-strong bg-surface-elevated text-body hover:bg-surface-sunken",
  danger: "border-[1.5px] border-red-200 bg-surface-elevated text-danger hover:bg-red-50",
  ghost: "text-body hover:bg-surface-sunken",
} as const;

const BUTTON_SIZES = { sm: "h-9 px-3.5 text-sm", md: "h-11 px-5 text-sm" } as const;

export function buttonClass(
  variant: keyof typeof BUTTON_VARIANTS = "primary",
  size: keyof typeof BUTTON_SIZES = "md",
): string {
  return `${BUTTON_BASE} ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]}`;
}

/** Small uppercase label above a number or field group. */
export function Eyebrow({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-[11px] font-bold tracking-[0.08em] text-muted uppercase ${className}`}>
      {children}
    </p>
  );
}

/** A thin progress bar: seats taken, checklist done. */
export function Meter({
  value,
  max,
  tone = "primary",
}: {
  value: number;
  max: number;
  tone?: "primary" | "amber";
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
    >
      <div
        className={`h-full rounded-full ${tone === "amber" ? "bg-amber" : "bg-primary"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-card border border-dashed border-line-strong px-6 py-10 text-center">
      <p className="font-semibold text-ink">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-card bg-surface-sunken ${className}`} />;
}
