// Loads the catalog seed (operators, trails, trips; no accounts) into the hosted dev
// database. Safe to run again: trips nobody has booked get fresh dates and their seed status back.
// supabase/seeds/02_accounts.sql is never loaded here: its accounts share a published password.

import { readFileSync } from "node:fs";
import { connectDevDb } from "./lib/dev-db.mjs";

const sql = readFileSync("supabase/seeds/01_catalog.sql", "utf8");
const { client, host } = await connectDevDb();

try {
  await client.query("begin");
  await client.query(sql);
  await client.query("commit");
  const { rows } = await client.query(
    "select count(*)::int as trails, (select count(*)::int from public.expeditions where status = 'published' and start_date > public.manila_today()) as open_trips from public.trails",
  );
  console.log(
    `Catalog loaded on ${host}: ${rows[0].trails} trails, ${rows[0].open_trips} bookable trips`,
  );
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(`Seed failed, nothing was changed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
