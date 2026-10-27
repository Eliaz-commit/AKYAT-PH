// Pushes waiting notifications to hikers' phones through Expo's push service. pg_cron
// calls this with the project secret key, at most once a minute and only when something
// is waiting (migration 20261027000300_push_notifications.sql).
//
// Secrets: EXPO_ACCESS_TOKEN only if the Expo project turns on "enhanced push security";
// otherwise none. Phones register through the app (lib/push.ts).
//
// Never log tokens or notification text: counts and error codes only.

import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";

const BATCH = 100;
// Expo takes up to 100 messages per request.
const CHUNK = 100;

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const expoToken = Deno.env.get("EXPO_ACCESS_TOKEN");

type Push = { id: string; title: string; body: string | null; link: string | null; tokens: string[] };
type Message = { to: string; title: string; body?: string; sound: "default"; data: { link: string | null } };
type Ticket = { status: "ok" | "error"; details?: { error?: string } };

// pg_cron sends the project's secret key, which isn't a JWT, so the gateway doesn't
// verify it (verify_jwt = false in config.toml). Only that key may send.
function isServiceRole(req: Request): boolean {
  const given = new TextEncoder().encode(req.headers.get("Authorization") ?? "");
  const expected = new TextEncoder().encode(`Bearer ${serviceKey}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

async function sendChunk(messages: Message[]): Promise<Ticket[] | null> {
  try {
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...(expoToken ? { Authorization: `Bearer ${expoToken}` } : {}),
      },
      body: JSON.stringify(messages),
    });
    if (!response.ok) {
      console.error(JSON.stringify({ step: "send", status: response.status }));
      return null;
    }
    const json = (await response.json()) as { data?: Ticket[] };
    return json.data ?? null;
  } catch {
    console.error(JSON.stringify({ step: "send", status: "network" }));
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (!isServiceRole(req)) return new Response(null, { status: 401 });

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.rpc("claim_notification_pushes", { p_limit: BATCH });
  if (error) {
    console.error(JSON.stringify({ step: "claim", code: error.code ?? "unknown" }));
    return Response.json({ error: "claim failed" }, { status: 500 });
  }
  const batch = (data ?? []) as Push[];
  if (batch.length === 0) return Response.json({ sent: 0 });

  // One message per phone, remembering which notification each one belongs to.
  const messages: { notification: string; message: Message }[] = batch.flatMap((n) =>
    n.tokens.map((to) => ({
      notification: n.id,
      message: {
        to,
        title: n.title,
        ...(n.body ? { body: n.body } : {}),
        sound: "default" as const,
        data: { link: n.link },
      },
    })),
  );

  const delivered = new Set<string>();
  const dead = new Set<string>();
  for (let i = 0; i < messages.length; i += CHUNK) {
    const chunk = messages.slice(i, i + CHUNK);
    const tickets = await sendChunk(chunk.map((m) => m.message));
    if (!tickets) continue;
    tickets.forEach((ticket, j) => {
      const item = chunk[j];
      if (!item) return;
      if (ticket.status === "ok") delivered.add(item.notification);
      else if (ticket.details?.error === "DeviceNotRegistered") dead.add(item.message.to);
    });
  }

  const sent = batch.filter((n) => delivered.has(n.id)).map((n) => n.id);
  const failed = batch.filter((n) => !delivered.has(n.id)).map((n) => n.id);
  const finish = await supabase.rpc("finish_notification_pushes", {
    p_sent: sent,
    p_failed: failed,
    p_dead_tokens: [...dead],
  });
  if (finish.error) {
    console.error(JSON.stringify({ step: "finish", code: finish.error.code ?? "unknown" }));
  }
  const summary = { sent: sent.length, failed: failed.length, forgotten: dead.size };
  console.log(JSON.stringify(summary));
  return Response.json(summary, { status: 200 });
});
