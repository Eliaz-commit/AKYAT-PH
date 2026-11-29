"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

// The Discover hero's background: trail photos that keep crossfading, each drifting slowly
// closer while it shows. It only waits while the hero is off screen or the tab is hidden
// (nobody sees it then), and stays on the first photo under reduced motion.

/** How long each photo stays before the next fades in. */
const SHOW_MS = 6500;

const REDUCED = "(prefers-reduced-motion: reduce)";

function subscribeMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function subscribeVisibility(onChange: () => void) {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

export function HeroSlideshow({ photos }: { photos: string[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<boolean[]>(() => photos.map(() => false));
  const [onScreen, setOnScreen] = useState(true);
  // The server render, and the first client render, stay still.
  const motionOk = useSyncExternalStore(
    subscribeMotion,
    () => !window.matchMedia(REDUCED).matches,
    () => false,
  );
  const pageVisible = useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const next = (active + 1) % photos.length;
  const running = motionOk && onScreen && pageVisible;
  const nextLoaded = loaded[next];

  // Moves on only once the next photo has loaded, so a fade never reveals a blank.
  useEffect(() => {
    if (!running || !nextLoaded || next === active) return;
    const timer = window.setTimeout(() => {
      setPrev(active);
      setActive(next);
    }, SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [running, nextLoaded, next, active]);

  // The first photo loads straight away; the rest wait for it so they don't slow it down.
  const restReady = loaded[0];

  return (
    <div ref={root} className="absolute inset-0 -z-10 overflow-hidden" aria-hidden>
      {photos.map((src, i) => {
        if (i > 0 && !restReady) return null;
        const shown = i === active || i === prev;
        return (
          <div
            key={src}
            // Ambient, so slower than UI motion: a 1.2 s crossfade. The new photo fades in
            // over the old one, which stays put underneath until it's covered.
            className={`absolute inset-0 transition-opacity duration-[1200ms] ease-in-out ${
              i === active
                ? "z-[2] opacity-100"
                : i === prev
                  ? "z-[1] opacity-100"
                  : "z-0 opacity-0"
            }`}
          >
            <Image
              src={src}
              alt=""
              fill
              sizes="100vw"
              loading={i === 0 ? "eager" : "lazy"}
              fetchPriority={i === 0 ? "high" : "low"}
              onLoad={() => setLoaded((l) => (l[i] ? l : l.map((v, j) => (j === i ? true : v))))}
              className={`object-cover ${shown && motionOk ? "hero-drift" : ""}`}
            />
          </div>
        );
      })}
      {/* Darkens the photos to the canopy green, and fades into the page. */}
      <div className="absolute inset-0 z-[3] bg-primary/55" />
      <div className="absolute inset-0 z-[3] bg-gradient-to-b from-[#012d1d]/40 via-[#012d1d]/50 to-primary" />
    </div>
  );
}
