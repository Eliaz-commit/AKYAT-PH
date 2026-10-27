import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronRight, ClipboardList, ShieldCheck, Store } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { initials } from "@/lib/format";
import { getOperatorContext } from "@/lib/operator";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "../login/actions";
import { EmailToggle } from "../notifications/notification-controls";
import { Climbs } from "./climbs";
import { DeleteAccount } from "./delete-account";
import { ProfileForm } from "./profile-form";
import { SecurityForms } from "./security-forms";

export const metadata: Metadata = { title: "My account" };

export default function AccountPage({ searchParams }: PageProps<"/account">) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10 md:px-8">
      <Suspense fallback={<div className="h-96 skeleton rounded-card bg-surface-sunken" />}>
        <Account searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Account({ searchParams }: Pick<PageProps<"/account">, "searchParams">) {
  const user = await requireUser("/account");
  const supabase = await createClient();
  const [{ data: profile }, operator, { data: blockers }, { data: auth }, params] =
    await Promise.all([
      supabase
        .from("profiles")
        .select(
          "full_name, phone, emergency_contact_name, emergency_contact_phone, email_notifications",
        )
        .eq("id", user.id)
        .maybeSingle(),
      getOperatorContext(),
      supabase.rpc("account_deletion_blockers"),
      // Asks the auth server, not the cookie, for sign-in methods and a pending email change.
      supabase.auth.getUser(),
      searchParams,
    ]);
  const providers = new Set(auth.user?.identities?.map((i) => i.provider) ?? []);
  // /auth/confirm sends people here after the first of two email-change links.
  const emailNotice =
    params.email === "confirm-other"
      ? "One link done. Now open the link we sent to your other email address to finish."
      : null;

  const links = [
    {
      href: "/bookings",
      icon: ClipboardList,
      title: "My bookings",
      text: "Trips, permits, and medical certificates",
    },
    operator
      ? {
          href: "/operator",
          icon: Store,
          title: operator.operator.name,
          text: "Open the operator dashboard",
        }
      : {
          href: "/operator/join",
          icon: Store,
          title: "Run a tour operator?",
          text: "List your climbs on AkyatPH",
        },
    ...(user.isAdmin
      ? [
          {
            href: "/admin",
            icon: ShieldCheck,
            title: "Admin",
            text: "Operators, payouts, trails, refunds, audit log",
          },
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-14 items-center justify-center rounded-full bg-primary font-headline text-lg font-bold text-white">
          {initials(user.fullName || user.email || "?")}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-3xl font-bold tracking-tight">
            {user.fullName || "My account"}
          </h1>
          <p className="truncate text-muted">{user.email}</p>
        </div>
        <form action={signOut}>
          <button
            type="submit"
            className="rounded-full border-[1.5px] border-line-strong px-4 py-2 text-sm font-semibold hover:bg-surface-sunken"
          >
            Sign out
          </button>
        </form>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {links.map((l) => (
          <li key={l.href}>
            <Link
              href={l.href}
              className="flex items-center gap-3 rounded-card border border-line bg-surface-elevated p-4 transition-shadow hover:shadow-raised"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
                <l.icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-ink">{l.title}</span>
                <span className="block truncate text-sm text-muted">{l.text}</span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>

      <Climbs />

      <section className="rounded-card border border-line bg-surface-elevated p-6">
        <h2 className="text-xl font-semibold">Your details</h2>
        <p className="mt-1 mb-5 text-sm text-muted">
          We fill these in for you as the booker on new bookings. The trip&apos;s operator sees them
          on the manifest.
        </p>
        <ProfileForm
          defaults={{
            fullName: profile?.full_name ?? user.fullName,
            phone: profile?.phone ?? "",
            emergencyContactName: profile?.emergency_contact_name ?? "",
            emergencyContactPhone: profile?.emergency_contact_phone ?? "",
          }}
        />
      </section>

      <SecurityForms
        email={user.email ?? ""}
        pendingEmail={auth.user?.new_email ?? null}
        hasPassword={providers.has("email")}
        hasGoogle={providers.has("google")}
        notice={emailNotice}
      />

      <section className="rounded-card border border-line bg-surface-elevated p-6">
        <h2 className="mb-4 text-xl font-semibold">Notifications</h2>
        <EmailToggle on={profile?.email_notifications ?? true} />
      </section>

      <DeleteAccount blockers={blockers ?? []} />
    </div>
  );
}
