// Stores the send-push-notifications Edge Function's URL in the hosted dev project's Vault,
// so pg_cron can call it (migration 20261027000300_push_notifications.sql). Run once:
//
//   node --env-file-if-exists=.env.local scripts/db-vault-push-url.mjs
//
// Reads the project ref from supabase/.temp/project-ref (written by `supabase link`).

import { readFileSync } from "node:fs";
import { connectDevDb } from "./lib/dev-db.mjs";

const ref = readFileSync("supabase/.temp/project-ref", "utf8").trim();
const url = `https://${ref}.supabase.co/functions/v1/send-push-notifications`;
const { client, host } = await connectDevDb();
try {
  const { rows } = await client.query(
    "select 1 from vault.decrypted_secrets where name = 'notification_pushes_url'",
  );
  if (rows.length) {
    await client.query(
      "select vault.update_secret(id, $1) from vault.secrets where name = 'notification_pushes_url'",
      [url],
    );
    console.log(`Updated notification_pushes_url on ${host}`);
  } else {
    await client.query("select vault.create_secret($1, 'notification_pushes_url')", [url]);
    console.log(`Stored notification_pushes_url on ${host}`);
  }
} finally {
  await client.end();
}
