// Gives an existing account operator or admin access on the hosted dev database, which
// has no test accounts (supabase/seeds/02_accounts.sql is never loaded there).
//
//   pnpm db:grant:remote <email> --operator summit-trails   owner of that operator
//   pnpm db:grant:remote <email> --admin                    AkyatPH admin
//
// Sign up in the app first; this only changes what an account can do.

import { connectDevDb } from "./lib/dev-db.mjs";

const args = process.argv.slice(2);
const email = args.find((a) => !a.startsWith("--") && a.includes("@"));
const opIndex = args.indexOf("--operator");
const operatorSlug = opIndex >= 0 ? args[opIndex + 1] : undefined;
const admin = args.includes("--admin");

if (!email || (!operatorSlug && !admin)) {
  console.error("Usage: pnpm db:grant:remote <email> [--operator <slug>] [--admin]");
  process.exit(1);
}

const { client, host } = await connectDevDb();
try {
  await client.query("begin");
  const { rows: users } = await client.query("select id from auth.users where email = $1", [email]);
  if (users.length === 0)
    throw new Error(`No account with email ${email}. Sign up in the app first.`);
  const userId = users[0].id;

  if (operatorSlug) {
    const { rows: ops } = await client.query(
      "select id, name from public.operators where slug = $1",
      [operatorSlug],
    );
    if (ops.length === 0) throw new Error(`No operator with slug ${operatorSlug}.`);
    await client.query(
      `insert into public.operator_members (operator_id, user_id, role) values ($1, $2, 'owner')
       on conflict (operator_id, user_id) do update set role = 'owner'`,
      [ops[0].id, userId],
    );
    console.log(`${email} is now an owner of ${ops[0].name} on ${host}.`);
  }
  if (admin) {
    await client.query("update public.profiles set is_admin = true where id = $1", [userId]);
    console.log(`${email} is now an admin on ${host}.`);
  }
  await client.query("commit");
} catch (error) {
  await client.query("rollback").catch(() => {});
  console.error(`Nothing was changed: ${error.message}`);
  process.exitCode = 1;
} finally {
  await client.end();
}
