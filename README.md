# AkyatPH

Hikers find and book guided climbs in the Philippines; tour operators run those trips, permits, and manifests from one dashboard.

- Design doc (scope, data model, architecture, roadmap): https://claude.ai/code/artifact/028d21fb-6439-4bf3-bb47-fc0d8e43763c
- Designs: Stitch project "Philippine Hiking App & Dashboard" (`7024264219031896182`); screenshots in [design/stitch](design/stitch)

## Stack

| Part                               | Tech                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------- |
| Mobile app (hikers)                | Expo SDK 57, Expo Router                                                        |
| Web app (hikers, operators, admin) | Next.js 16 (App Router, Cache Components)                                       |
| Backend                            | Supabase: Postgres 17 + PostGIS, Auth, Storage, Realtime, pg_cron               |
| Shared code                        | `packages/schemas` (zod), `packages/db` (generated types), `packages/ui-tokens` |
| Monorepo                           | pnpm 12 workspaces + Turborepo                                                  |

## First run

Needs Node 24, pnpm 12 (`npm install -g pnpm`), and [Docker Desktop](https://www.docker.com/products/docker-desktop/) running.

```bash
pnpm install
pnpm db:start                 # first run downloads the Supabase images
pnpm exec supabase status     # copy "Publishable key"
```

Create `apps/web/.env.local` from `apps/web/.env.example` and `apps/mobile/.env` from `apps/mobile/.env.example`, and paste the publishable key into both. Then:

```bash
pnpm db:reset    # apply migrations and seed data
pnpm db:test     # access-rule and booking-flow tests (Phase 2 gate)
pnpm db:types    # regenerate packages/db/src/database.types.ts
pnpm --filter @akyatph/web dev          # http://localhost:3000
pnpm --filter @akyatph/mobile start     # Expo dev server
```

Supabase Studio runs at http://127.0.0.1:54323 and the email inbox (Mailpit) at http://127.0.0.1:54324.

## Hosted dev database (no Docker)

For machines without Docker, a free Supabase project stands in for the local database.
It holds the schema only: no seed, because the seed's test accounts share a published password.

1. On [supabase.com](https://supabase.com/dashboard), create a project named `akyatph-dev` in the Southeast Asia (Singapore) region. Save the database password in your password manager.
2. Link and push the migrations. `link` and `db push` ask for the database password.

   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <project-ref>
   pnpm exec supabase db push
   ```

3. Copy `.env.example` to `.env.local` and fill in `DEV_DB_URL` from **Connect → Session pooler**.
4. Run the tests. Each file runs in a transaction that is rolled back, so nothing is kept.

   ```bash
   pnpm db:test:remote
   ```

After adding a migration, run `pnpm exec supabase db push` again, then `pnpm db:types:remote` to regenerate types from the hosted schema.

## Local test accounts

Created by `supabase/seed.sql`, local database only. All use the password `QFkdbMByhGa9UTEE`.

| Email                   | Role                                          |
| ----------------------- | --------------------------------------------- |
| admin@akyatph.test      | Platform admin                                |
| owner@summittrails.test | Owner, Summit Trails Co. (verified)           |
| owner@ridgeline.test    | Owner, Ridgeline Treks (pending verification) |
| hiker@akyatph.test      | Hiker with a confirmed Mt. Pulag booking      |
| hiker2@akyatph.test     | Hiker with an unpaid Mt. Ulap hold            |

## Layout

```
apps/mobile        Expo app
apps/web           Next.js app
packages/db        Database types (generated)
packages/schemas   Input validation and shared constants
packages/ui-tokens Design tokens from the Stitch design system
supabase/          Migrations, seed, pgTAP tests, config
design/stitch      Screenshots of the Stitch designs
```

## Scripts

| Command                          | What it does                                        |
| -------------------------------- | --------------------------------------------------- |
| `pnpm dev`                       | Run every app in dev mode                           |
| `pnpm typecheck` / `pnpm lint`   | Check all packages                                  |
| `pnpm db:start` / `pnpm db:stop` | Start or stop local Supabase                        |
| `pnpm db:reset`                  | Rebuild the local database from migrations and seed |
| `pnpm db:test`                   | Run the pgTAP tests in `supabase/tests`             |
| `pnpm db:types`                  | Regenerate TypeScript types from the local schema   |
| `pnpm db:test:remote`            | Run the pgTAP tests on the hosted dev database      |
| `pnpm db:types:remote`           | Regenerate TypeScript types from the hosted schema  |
