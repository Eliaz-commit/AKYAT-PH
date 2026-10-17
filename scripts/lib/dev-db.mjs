// Connects to the hosted dev database named by DEV_DB_URL (the session pooler
// connection string in .env.local).

import { readFileSync } from "node:fs";
import pg from "pg";

export async function connectDevDb() {
  const url = process.env.DEV_DB_URL;
  if (!url) {
    console.error("DEV_DB_URL is not set. Add it to .env.local (see README, Hosted dev database).");
    process.exit(1);
  }

  // Supabase signs its database certificates with its own CA. Point DEV_DB_CA at the
  // downloaded CA file (Dashboard → Database settings → SSL) to verify the server.
  const ssl = process.env.DEV_DB_CA
    ? { ca: readFileSync(process.env.DEV_DB_CA, "utf8") }
    : { rejectUnauthorized: false };

  const client = new pg.Client({ connectionString: url, ssl });
  try {
    await client.connect();
  } catch (error) {
    console.error(`Couldn't connect to the dev database: ${error.message}`);
    process.exit(1);
  }
  return { client, host: new URL(url).host };
}
