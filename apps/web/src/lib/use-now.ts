"use client";

import { useSyncExternalStore } from "react";

// One shared one-second clock for countdowns. It reads null on the server, so the first
// render in the browser matches the server's and there's no hydration mismatch.

const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;
let second = 0;

function read(): number {
  const now = Math.floor(Date.now() / 1000);
  if (now !== second) second = now;
  return second;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  timer ??= setInterval(() => {
    read();
    for (const l of listeners) l();
  }, 1000);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

/** The current time in whole seconds, ticking every second; null while rendering on the server. */
export function useNowSeconds(): number | null {
  return useSyncExternalStore(subscribe, read, () => null);
}
