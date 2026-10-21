"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@akyatph/db";
import { supabasePublishableKey, supabaseUrl } from "./env";

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Browser client that shares the signed-in session cookies, for Realtime subscriptions. */
export function getBrowserClient() {
  client ??= createBrowserClient<Database>(supabaseUrl(), supabasePublishableKey());
  return client;
}
