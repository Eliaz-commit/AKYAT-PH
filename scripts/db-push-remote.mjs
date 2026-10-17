// Applies new migrations to the linked hosted dev project without asking for the
// database password: the CLI reads it from SUPABASE_DB_PASSWORD, taken here from
// DEV_DB_URL in .env.local.

import { spawnSync } from "node:child_process";

const url = process.env.DEV_DB_URL;
if (!url) {
  console.error("DEV_DB_URL is not set. Add it to .env.local (see README, Hosted dev database).");
  process.exit(1);
}

const { status } = spawnSync("supabase", ["db", "push", "--linked", "--yes"], {
  stdio: "inherit",
  // .cmd shims need a shell on Windows. The password travels in the environment,
  // never on the command line, so the shell can't mangle or echo it.
  shell: process.platform === "win32",
  env: { ...process.env, SUPABASE_DB_PASSWORD: decodeURIComponent(new URL(url).password) },
});
process.exit(status ?? 1);
