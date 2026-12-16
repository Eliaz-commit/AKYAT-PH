"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FileUp, Star, Timer, TimerOff } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase/client";
import { useNowSeconds } from "@/lib/use-now";
import { countdown, peso, plural } from "@/lib/format";
import { cancelBooking, payBooking, submitMedicalCertificate, submitReview } from "../actions";

export function HoldCard({
  bookingId,
  holdExpiresAt,
  seats,
  total,
  trailSlug,
  testMode,
}: {
  bookingId: string;
  holdExpiresAt: string | null;
  seats: number;
  total: number;
  trailSlug: string;
  testMode: boolean;
}) {
  const now = useNowSeconds();
  // Back from PayMongo's checkout: BookingLive refreshes the page when the webhook lands.
  const confirming = useSearchParams().has("paid");
  // Unknown until the browser's clock is read, so the server and first render agree.
  const secondsLeft =
    now === null ? null : holdExpiresAt ? Date.parse(holdExpiresAt) / 1000 - now : 0;
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string>();
  const lapsed = secondsLeft !== null && secondsLeft <= 0;

  return (
    <section className="rounded-card border border-amber-border bg-amber-soft p-5 text-amber-text">
      {lapsed ? (
        <div className="flex flex-wrap items-center gap-4">
          <TimerOff className="size-8 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Your hold ran out</p>
            <p className="text-sm">
              The seats are going back on sale. Book again if there are still seats left.
            </p>
          </div>
          <Link
            href={`/trails/${trailSlug}`}
            className="rounded-full border-[1.5px] border-amber-text px-4 py-2 text-sm font-semibold hover:bg-amber-border/40"
          >
            Back to the trail
          </Link>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-bold tracking-[0.08em] uppercase">Step 2 of 2 · Payment</p>
            {testMode && (
              <span className="rounded-full bg-white/70 px-2.5 py-0.5 text-xs font-bold">
                Test mode
              </span>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-4">
            <Timer className="size-9 shrink-0" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-sm">Seats held for</p>
              {/* A timer role, so screen readers don't announce every tick. */}
              <p className="font-headline text-3xl font-extrabold" role="timer">
                {secondsLeft === null ? "--:--" : countdown(secondsLeft)}
              </p>
              <p className="text-sm">
                Pay before the timer ends to confirm {plural(seats, "seat")}.
              </p>
            </div>
            {confirming ? (
              <p role="status" className="font-semibold">
                Confirming your payment…
              </p>
            ) : (
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await payBooking(bookingId);
                    // Nothing comes back when the action sends the browser to PayMongo.
                    setProblem(result?.error);
                  })
                }
                className="press h-12 rounded-full bg-terracotta px-6 font-semibold text-white hover:bg-terracotta-hover disabled:opacity-60"
              >
                {pending ? "Paying…" : `Pay ${peso(total)}`}
              </button>
            )}
          </div>
        </>
      )}
      {problem && (
        <p role="alert" className="mt-3 text-sm font-semibold text-danger">
          {problem}
        </p>
      )}
    </section>
  );
}

/** Re-renders when the payment lands, the permit moves, or a certificate is reviewed. */
export function BookingLive({
  bookingId,
  expeditionId,
}: {
  bookingId: string;
  expeditionId: string;
}) {
  const router = useRouter();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const supabase = getBrowserClient();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => router.refresh(), 300);
    };
    (async () => {
      // Subscribe with the hiker's token, or RLS treats the socket as anonymous.
      const { data } = await supabase.auth.getSession();
      if (cancelled || !data.session) return;
      await supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`booking-${bookingId}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "bookings", filter: `id=eq.${bookingId}` },
          refresh,
        )
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "permits",
            filter: `expedition_id=eq.${expeditionId}`,
          },
          refresh,
        )
        // RLS only sends this hiker's own clearances.
        .on("postgres_changes", { event: "*", schema: "public", table: "clearances" }, refresh)
        .subscribe((status) => setConnected(status === "SUBSCRIBED"));
    })();
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (channel) supabase.removeChannel(channel);
    };
  }, [router, bookingId, expeditionId]);

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold text-primary">
      <span
        className={`size-1.5 rounded-full ${connected ? "bg-primary-hover" : "bg-line-strong"}`}
        aria-hidden
      />
      {connected ? "Live" : "Connecting…"}
    </span>
  );
}

// Medical certificates are sensitive personal information (RA 10173). They go to the
// private medical-files bucket at <booking_id>/<participant_id>/<random>.<ext> and are
// never logged. The stored name is random because file names often carry the hiker's name.
const EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};
const MAX_BYTES = 10 * 1024 * 1024; // matches the bucket's file_size_limit

export function MedicalUpload({
  bookingId,
  participantId,
}: {
  bookingId: string;
  participantId: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string>();

  function upload(file: File) {
    setProblem(undefined);
    const extension = EXTENSIONS[file.type];
    if (!extension) return setProblem("Choose a PDF, JPG, or PNG file.");
    if (file.size > MAX_BYTES) return setProblem("Choose a file under 10 MB.");
    const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const path = `${bookingId}/${participantId}/${name}.${extension}`;
    startTransition(async () => {
      const { error } = await getBrowserClient()
        .storage.from("medical-files")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) return setProblem("The file didn't upload. Check your connection and try again.");
      const result = await submitMedicalCertificate(bookingId, participantId, path);
      setProblem(result.error);
    });
  }

  return (
    <div className="flex flex-col gap-1">
      <input
        ref={input}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      <button
        type="button"
        disabled={pending}
        onClick={() => input.current?.click()}
        className="inline-flex items-center gap-2 self-start rounded-full bg-danger px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
      >
        <FileUp className="size-4" aria-hidden />
        {pending ? "Uploading…" : "Upload medical certificate"}
      </button>
      {problem && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}

export function CancelBooking({ bookingId, held }: { bookingId: string; held: boolean }) {
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string>();
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          const question = held
            ? "Cancel this booking? Your held seats go back on sale."
            : "Cancel this booking? Your seats go back on sale and your payment is refunded in full.";
          if (window.confirm(question)) {
            startTransition(async () => setProblem((await cancelBooking(bookingId)).error));
          }
        }}
        className="text-sm font-semibold text-danger hover:underline disabled:opacity-60"
      >
        {pending ? "Cancelling…" : "Cancel booking"}
      </button>
      {problem && (
        <p role="alert" className="text-xs font-semibold text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}

export type MyReview = {
  rating: number;
  body: string | null;
  operator_reply: string | null;
  hidden_reason: string | null;
} | null;

/** Rate the trip after it's over, or see and edit the rating. */
export function ReviewCard({
  bookingId,
  operatorName,
  review,
}: {
  bookingId: string;
  operatorName: string;
  review: MyReview;
}) {
  const [editing, setEditing] = useState(!review);
  const [rating, setRating] = useState(review?.rating ?? 0);
  const [body, setBody] = useState(review?.body ?? "");
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string>();

  if (review && !editing) {
    return (
      <section className="rounded-card border border-line bg-surface-elevated p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold">Your review</h2>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="text-sm font-semibold text-primary hover:underline"
          >
            Edit
          </button>
        </div>
        <div
          className="mt-2 flex gap-0.5"
          role="img"
          aria-label={`${review.rating} out of 5 stars`}
        >
          {[1, 2, 3, 4, 5].map((i) => (
            <StarIcon key={i} filled={i <= review.rating} />
          ))}
        </div>
        {review.body && <p className="mt-2 text-body">{review.body}</p>}
        {review.hidden_reason && (
          <p className="mt-2 rounded-lg bg-amber-soft p-3 text-sm text-amber-text">
            AkyatPH hid this review from other hikers: {review.hidden_reason}
          </p>
        )}
        {review.operator_reply && (
          <div className="mt-3 rounded-xl bg-surface p-3 text-sm">
            <p className="font-semibold text-ink">Reply from {operatorName}</p>
            <p className="mt-0.5 text-body">{review.operator_reply}</p>
          </div>
        )}
      </section>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (rating < 1) return setProblem("Pick a rating from 1 to 5 stars.");
        setProblem(undefined);
        startTransition(async () => {
          const result = await submitReview(bookingId, rating, body);
          if (result.error) setProblem(result.error);
          else setEditing(false);
        });
      }}
      className="rounded-card border border-amber-border bg-amber-soft/40 p-5"
    >
      <h2 className="text-xl font-semibold">How was your climb?</h2>
      <p className="mt-1 text-sm text-muted">
        Your review helps other hikers choose. It shows your first name and last initial.
      </p>
      <fieldset className="mt-4">
        <legend className="sr-only">Rating</legend>
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <label key={i} className="cursor-pointer" title={`${i} star${i === 1 ? "" : "s"}`}>
              <input
                type="radio"
                name="rating"
                value={i}
                checked={rating === i}
                onChange={() => setRating(i)}
                className="sr-only"
              />
              <StarIcon filled={i <= rating} large />
              <span className="sr-only">
                {i} star{i === 1 ? "" : "s"}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="review-body" className="mt-4 block text-sm font-semibold text-body">
        What should other hikers know? <span className="font-normal text-muted">(optional)</span>
      </label>
      <textarea
        id="review-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={4}
        maxLength={2000}
        placeholder={`The guides, the pace, the camp, ${operatorName}'s organizing…`}
        className="mt-1.5 w-full rounded-lg border border-input bg-white px-3 py-2 text-body outline-none focus:border-primary focus:ring-3 focus:ring-primary/15"
      />
      {problem && (
        <p role="alert" className="mt-2 text-sm font-semibold text-danger">
          {problem}
        </p>
      )}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-full bg-primary px-5 py-2.5 font-semibold text-white hover:bg-primary-hover disabled:opacity-60"
        >
          {pending ? "Saving…" : review ? "Save review" : "Post review"}
        </button>
        {review && (
          <button
            type="button"
            onClick={() => setEditing(false)}
            className="rounded-full px-4 py-2.5 font-semibold text-muted hover:bg-surface-sunken"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function StarIcon({ filled, large }: { filled: boolean; large?: boolean }) {
  return (
    <Star
      className={`${large ? "size-8" : "size-5"} ${filled ? "fill-amber text-amber" : "fill-white text-line-strong"}`}
      aria-hidden
    />
  );
}
