import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { MEDICAL_RETENTION_DAYS } from "@akyatph/schemas";

export const metadata: Metadata = {
  title: "Privacy notice",
  description: "What AkyatPH collects when you book a climb, why, who sees it, and for how long.",
};

const PRIVACY_EMAIL = process.env.NEXT_PUBLIC_PRIVACY_EMAIL;

export default function PrivacyPage() {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 md:px-8">
      <p className="text-xs font-bold tracking-[0.1em] text-terracotta uppercase">
        Data Privacy Act (RA 10173)
      </p>
      <h1 className="mt-1 text-4xl font-bold tracking-tight">Privacy notice</h1>
      <p className="mt-3 text-lg text-muted">
        Booking a climb means sharing details the park, the LGU, and your operator need to keep you
        safe. Here is what AkyatPH collects, why, who sees it, and for how long.
      </p>

      <Section title="What we collect">
        <ul>
          <li>
            <strong>Your account:</strong> your name, email, and, if you add them, your mobile
            number and emergency contact.
          </li>
          <li>
            <strong>Each hiker on a booking:</strong> full name, birthdate, mobile number if given,
            and an emergency contact.
          </li>
          <li>
            <strong>Fit-to-climb medical certificates</strong> you upload for each hiker. These are
            sensitive personal information under the Data Privacy Act.
          </li>
          <li>
            <strong>Payments:</strong> the amount, its status, and the payment provider&apos;s
            reference. We never see or store your card or e-wallet details.
          </li>
        </ul>
      </Section>

      <Section title="Why we use it">
        <ul>
          <li>To book your seats and arrange the trip with its tour operator.</li>
          <li>
            To file the trip&apos;s permits. Protected areas and LGUs check every hiker, so the
            operator submits the group&apos;s names and birthdates to the LGU, PAMB, and DENR desks.
          </li>
          <li>For your safety on the mountain: emergency contacts and fit-to-climb clearance.</li>
        </ul>
        <p>We ask for your consent each time you book.</p>
      </Section>

      <Section title="Who sees it">
        <ul>
          <li>You, for your own bookings.</li>
          <li>
            The verified operator running your trip, who sees its manifest and medical certificates
            and passes the manifest to the permit desks.
          </li>
          <li>
            AkyatPH admins, only to support you and keep the platform safe. Admin actions such as
            verifying operators, refunds, and trail edits are logged.
          </li>
        </ul>
        <p>Other hikers and other operators never see your details.</p>
      </Section>

      <Section title="How long we keep it">
        <ul>
          <li>
            Medical certificates are deleted {MEDICAL_RETENTION_DAYS} days after the trip ends. We
            keep only whether each one was verified, by whom, and when.
          </li>
          <li>Booking records stay in your account so you can see your trip history.</li>
        </ul>
      </Section>

      <Section title="Your rights">
        <p>
          Under the Data Privacy Act you can ask what we hold about you, correct it, object to its
          use, ask for it to be deleted, and complain to the National Privacy Commission.
        </p>
        <p>
          You can correct your own details, or delete your account, on your{" "}
          <Link href="/account" className="font-semibold text-primary hover:underline">
            account page
          </Link>{" "}
          or in the app. Deleting it erases your profile and your group&apos;s details on your
          bookings; operators keep the bookings themselves, without names, for their accounts.{" "}
          {PRIVACY_EMAIL ? (
            <>
              For anything else, email{" "}
              <a
                href={`mailto:${PRIVACY_EMAIL}`}
                className="font-semibold text-primary hover:underline"
              >
                {PRIVACY_EMAIL}
              </a>
              .
            </>
          ) : (
            "A contact for other privacy requests will be listed here before AkyatPH opens to the public."
          )}
        </p>
      </Section>
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <div className="mt-3 flex flex-col gap-3 text-body [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-2">
        {children}
      </div>
    </section>
  );
}
