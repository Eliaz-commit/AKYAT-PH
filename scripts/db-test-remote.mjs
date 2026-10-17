// Runs the pgTAP files in supabase/tests/database against the hosted dev database,
// for machines without Docker (`supabase test db` runs pg_prove in a container).
// Each file must wrap itself in `begin; … rollback;` so nothing it writes is kept.
//
//   pnpm db:test:remote                     every file
//   pnpm db:test:remote <file.test.sql>…    just these
//
// Reads DEV_DB_URL (the session pooler connection string) from .env.local.

import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import pg from "pg";

const url = process.env.DEV_DB_URL;
if (!url) {
  console.error("DEV_DB_URL is not set. Add it to .env.local (see README, Hosted dev database).");
  process.exit(1);
}

const dir = "supabase/tests/database";
const files =
  process.argv.length > 2
    ? process.argv.slice(2)
    : readdirSync(dir)
        .filter((f) => f.endsWith(".test.sql"))
        .sort()
        .map((f) => join(dir, f));

// Supabase signs its database certificates with its own CA. Point DEV_DB_CA at the
// downloaded CA file (Dashboard → Database settings → SSL) to verify the server.
const ssl = process.env.DEV_DB_CA
  ? { ca: readFileSync(process.env.DEV_DB_CA, "utf8") }
  : { rejectUnauthorized: false };

const client = new pg.Client({ connectionString: url, ssl });
await client.connect();
console.log(`pgTAP on ${new URL(url).host}\n`);

let failed = 0;

for (const file of files) {
  const name = basename(file);
  const sql = readFileSync(file, "utf8");

  const code = sql.replace(/--.*$/gm, "").trim();
  if (!/^begin;/i.test(code) || !/rollback;$/i.test(code)) {
    console.log(`✗ ${name}: must start with "begin;" and end with "rollback;"`);
    failed++;
    continue;
  }

  let results;
  try {
    results = [].concat(await client.query(sql));
  } catch (error) {
    await client.query("rollback").catch(() => {});
    console.log(`✗ ${name}: ${error.message}${error.where ? `\n    ${error.where}` : ""}`);
    failed++;
    continue;
  }

  // pgTAP returns its output as single-column text rows; other selects in the file
  // (fixtures, set_config) return values that never look like TAP lines.
  const lines = results
    .filter((r) => r.fields?.length === 1)
    .flatMap((r) => r.rows.map((row) => String(Object.values(row)[0] ?? "")))
    .flatMap((value) => value.split("\n"))
    .filter((line) => /^(not )?ok \d+|^#|^1\.\.\d+$/.test(line));

  const planned = Number(lines.find((l) => /^1\.\.\d+$/.test(l))?.slice(3) ?? NaN);
  const ran = lines.filter((l) => /^(not )?ok \d+/.test(l));
  const notOk = ran.filter((l) => l.startsWith("not ok"));

  if (notOk.length === 0 && ran.length === planned) {
    console.log(`✓ ${name}  ${ran.length}/${planned}`);
    continue;
  }

  failed++;
  console.log(`✗ ${name}  ${ran.length - notOk.length}/${planned}`);
  for (const line of lines.filter((l) => l.startsWith("not ok") || l.startsWith("#"))) {
    console.log(`    ${line}`);
  }
}

await client.end();
console.log(failed ? `\n${failed} file(s) failed` : "\nAll files passed");
process.exit(failed ? 1 : 0);
