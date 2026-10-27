"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import { getBrowserClient } from "@/lib/supabase/client";

/**
 * Saves a trail to the hiker's list (the Saved tab in the app, and the account page).
 * It reads the hiker's state in the browser so trail pages stay cached for everyone.
 * Signed out, it goes to sign-in and back.
 */
export function SaveTrailButton({
  trailId,
  trailName,
  slug,
  variant = "photo",
}: {
  trailId: string;
  trailName: string;
  slug: string;
  /** "photo": a frosted pill over the trail photo. "inline": a small heart in a list. */
  variant?: "photo" | "inline";
}) {
  const router = useRouter();
  const [state, setState] = useState<{ user: string | null; saved: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const supabase = getBrowserClient();
    let active = true;
    void supabase.auth.getUser().then(async ({ data }) => {
      const user = data.user?.id ?? null;
      if (!user) {
        if (active) setState({ user: null, saved: false });
        return;
      }
      const { data: rows } = await supabase
        .from("saved_trails")
        .select("trail_id")
        .eq("trail_id", trailId);
      if (active) setState({ user, saved: !!rows?.length });
    });
    return () => {
      active = false;
    };
  }, [trailId]);

  async function toggle() {
    if (!state?.user) {
      router.push(`/login?next=${encodeURIComponent(`/trails/${slug}`)}`);
      return;
    }
    const next = !state.saved;
    setState({ ...state, saved: next });
    setBusy(true);
    const supabase = getBrowserClient();
    const { error } = next
      ? await supabase.from("saved_trails").insert({ trail_id: trailId })
      : await supabase.from("saved_trails").delete().eq("trail_id", trailId);
    setBusy(false);
    if (error && error.code !== "23505") setState({ ...state, saved: !next });
    else if (variant === "inline") router.refresh();
  }

  const saved = state?.saved ?? false;
  const label = saved ? `Remove ${trailName} from saved trails` : `Save ${trailName}`;

  if (variant === "inline") {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={busy || !state}
        aria-label={label}
        aria-pressed={saved}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-terracotta transition-transform active:scale-90 disabled:opacity-60"
      >
        <Heart className={`size-5 ${saved ? "fill-current" : ""}`} aria-hidden />
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy || !state}
      aria-label={label}
      aria-pressed={saved}
      className="inline-flex items-center gap-2 rounded-full bg-white/90 px-4 py-2 text-sm font-semibold text-ink shadow-sm backdrop-blur transition-transform hover:bg-white active:scale-95 disabled:opacity-70"
    >
      <Heart
        className={`size-4 ${saved ? "fill-terracotta text-terracotta" : "text-ink"}`}
        aria-hidden
      />
      {saved ? "Saved" : "Save trail"}
    </button>
  );
}
