import Link from "next/link";
import type { ReactNode } from "react";
import { Mountain } from "lucide-react";

/** Sidebar on desktop, a top bar with scrolling nav on phones. */
export function DashboardShell({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-full flex-1 flex-col lg:flex-row">
      <aside className="border-b border-line bg-surface-elevated lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-72 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0">
        {sidebar}
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

export function Brand({ label }: { label: string }) {
  return (
    <Link href="/" className="flex items-center gap-3">
      <span className="flex size-10 items-center justify-center rounded-xl bg-primary text-white">
        <Mountain className="size-5" aria-hidden />
      </span>
      <span className="leading-tight">
        <span className="block font-headline text-lg font-extrabold tracking-tight text-ink">
          AkyatPH
        </span>
        <span className="block text-[10px] font-bold tracking-[0.12em] text-muted uppercase">
          {label}
        </span>
      </span>
    </Link>
  );
}

/** The bar above each dashboard page: breadcrumbs on the left, actions on the right. */
export function PageHeader({
  crumbs,
  title,
  description,
  badges,
  actions,
}: {
  crumbs?: { href?: string; label: string }[];
  title: ReactNode;
  description?: ReactNode;
  badges?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="border-b border-line bg-surface-elevated px-4 py-6 md:px-8">
      {crumbs && (
        <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          {crumbs.map((c, i) => (
            <span key={i} className="flex items-center gap-2">
              {i > 0 && <span className="text-line-strong">/</span>}
              {c.href ? (
                <Link href={c.href} className="text-muted hover:text-primary">
                  {c.label}
                </Link>
              ) : (
                <span className="font-medium text-body">{c.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl leading-tight font-bold tracking-tight md:text-3xl">{title}</h1>
            {badges}
          </div>
          {description && <div className="mt-1.5 max-w-2xl text-muted">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function PageBody({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <main className={`flex-1 px-4 py-6 md:px-8 md:py-8 ${className}`}>{children}</main>;
}
