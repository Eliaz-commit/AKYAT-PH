# AkyatPH

Two-sided hiking platform for the Philippines. Scope, data model, decisions, and roadmap live in the design doc:
https://claude.ai/code/artifact/028d21fb-6439-4bf3-bb47-fc0d8e43763c. Designs are in Stitch project `7024264219031896182`.

Current phase: 4 (Operator dashboard, in `apps/web` under `/operator` and `/admin`). Gate: the operator sees a hiker's booking land live. The mobile hiker loop (Phase 3) is done for now. Phase 2 (Foundation) passed with every pgTAP test green.

## Framework versions are newer than training data

- `apps/web` is Next.js 16. Read `apps/web/node_modules/next/dist/docs/` before writing web code. `middleware.ts` is now `proxy.ts`. Cache Components is on: anything reading `cookies()`, `headers()` or `searchParams` must render inside `<Suspense>`.
- `apps/mobile` is Expo SDK 57. Read https://docs.expo.dev/versions/v57.0.0/ before writing mobile code.
- TypeScript is pinned to `~6.0` because typescript-eslint doesn't support 7 yet.

## Database rules

- Every state change (seats, booking status, permit stage, clearances, operator verification) goes through a `security definer` function with `set search_path = ''`. Clients never get UPDATE on those columns.
- New tables: enable RLS, then `revoke all ... from anon, authenticated` (Supabase's default privileges grant everything) and grant back only the columns clients may write.
- New functions: `revoke execute ... from public, anon, authenticated`, then grant to the roles that need it.
- Every new policy or function gets a pgTAP test in `supabase/tests/database/`.
- Postgres enums are mirrored in `packages/schemas/src/constants.ts`; change both together.
- Money is `numeric(10,2)` pesos. "Today" is `public.manila_today()`, not `current_date`.
- After schema changes run `pnpm db:types` and commit the regenerated `packages/db/src/database.types.ts`.

## Privacy

Participants' birthdates, contacts, and medical files are sensitive personal information under RA 10173. Medical files live in the private `medical-files` bucket at `<booking_id>/<participant_id>/<file>`. Never log them or put them in URLs or cache keys.

## Commands

`pnpm typecheck`, `pnpm lint`, `pnpm db:reset`, `pnpm db:test`, `pnpm db:types`. See README.md for first-run setup.

This machine has no Docker, so the local database commands don't run here. Use the hosted dev project instead: `pnpm db:push:remote` applies migrations, `pnpm db:seed:remote` loads trails and trips, `pnpm db:test:remote` runs the pgTAP tests, `pnpm db:types:remote` regenerates types.
