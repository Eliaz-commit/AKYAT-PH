// Deletes medical certificates past retention from the private medical-files bucket,
// then clears their paths on the clearances. pg_cron calls this once a day with the
// project secret key (migration 20261017120100_medical_file_purge_schedule.sql).
//
// Paths name the booking and participant, sensitive personal information under
// RA 10173. Never log them, or error messages that could quote them: counts and
// error codes only.

import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";

const BUCKET = "medical-files";
const PAGE = 1000; // paths per listing call
const BATCH = 100; // paths per Storage delete request
const MAX_ROUNDS = 20; // per run; tomorrow's run picks up anything left

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// pg_cron sends the project's secret key, which isn't a JWT, so the gateway doesn't
// verify it (verify_jwt = false in config.toml). Only that key may run the purge.
function isServiceRole(req: Request): boolean {
  const given = new TextEncoder().encode(req.headers.get("Authorization") ?? "");
  const expected = new TextEncoder().encode(`Bearer ${serviceKey}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

function failure(step: string, code: string | undefined) {
  console.error(JSON.stringify({ step, code: code ?? "unknown" }));
  return Response.json({ error: `${step} failed` }, { status: 500 });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  if (!isServiceRole(req)) return new Response(null, { status: 401 });

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let deleted = 0;
  let failedBatches = 0;

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const { data, error } = await supabase.rpc("list_expired_medical_files", { p_limit: PAGE });
    if (error) return failure("list", error.code);
    const paths = data as string[];
    if (paths.length === 0) break;

    let removed = 0;
    for (let i = 0; i < paths.length; i += BATCH) {
      const result = await supabase.storage.from(BUCKET).remove(paths.slice(i, i + BATCH));
      if (result.error) {
        failedBatches++;
        continue;
      }
      removed += result.data.length;
    }
    deleted += removed;

    // A short page was the last one. A round that removed nothing would only list
    // the same paths again.
    if (paths.length < PAGE || removed === 0) break;
  }

  const { data: cleared, error } = await supabase.rpc("clear_purged_medical_paths");
  if (error) return failure("clear", error.code);

  const summary = { deleted, cleared: cleared as number, failedBatches };
  console.log(JSON.stringify(summary));
  return Response.json(summary, { status: failedBatches > 0 ? 500 : 200 });
});
