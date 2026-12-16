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
It gets the schema and the catalog seed (trails and trips), but never the test accounts, which share a published password. Sign up in the app to get a hiker account there.

1. On [supabase.com](https://supabase.com/dashboard), create a project named `akyatph-dev` in the Southeast Asia (Singapore) region. Save the database password in your password manager.
2. Link and push the migrations. `link` and `db push` ask for the database password.

   ```bash
   pnpm exec supabase login
   pnpm exec supabase link --project-ref <project-ref>
   pnpm exec supabase db push
   ```

3. Copy `.env.example` to `.env.local` and fill in `DEV_DB_URL` from **Connect → Session pooler**.
4. Load the catalog, then run the tests. Each test file runs in a transaction that is rolled back, so tests leave nothing behind.

   ```bash
   pnpm db:seed:remote
   pnpm db:test:remote
   ```

5. Point the apps at the hosted project. In `apps/mobile/.env`, set `EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the publishable key from **Project Settings → API Keys**. Put the same two values in `apps/web/.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. For sign-up to work without email links, turn off **Authentication → Sign In / Providers → Email → Confirm email** on the dev project.

After adding a migration, run `pnpm db:push:remote`, then `pnpm db:types:remote` to regenerate types from the hosted schema.

### Operator and admin access

The web app's operator portal lives at `/operator` and the admin pages at `/admin`. An account that registers an operator at `/operator/join` starts as pending and can only save drafts until an admin verifies it. The hosted project has no test accounts, so give your own account access after signing up:

```bash
pnpm db:grant:remote you@example.com --operator summit-trails   # owner of the seeded, verified operator
pnpm db:grant:remote you@example.com --admin                    # verify operators at /admin/operators
```

Owners add staff from `/operator/team`: they enter the person's email and send them the invite link it makes. The link works once, for 7 days, after the person signs in with that email. Owners set up, edit, publish, and cancel trips and manage the team; staff run trips (permits, medical checks, check-in, guides).

Trips close themselves: pg_cron runs `complete_finished_expeditions()` daily at 00:05 Manila, which marks every published trip that ended before today, and its paid bookings, completed.

Operators upload their DOT accreditation, mayor's permit, and DTI or SEC registration in Settings. The files go to the private `operator-documents` bucket; only the operator's owners and admins can open them, from Settings and `/admin/operators`.

Admins also edit trails (details, cover photo, and stops) at `/admin/trails`, cancel and refund bookings at `/admin/bookings`, and read the audit log at `/admin/audit`. Trail edits and refunds are logged.

### Google sign-in

The web app's "Continue with Google" button stays hidden until you set it up:

1. In Google Cloud, create an OAuth client (**APIs & Services → Credentials → OAuth client ID**, type _Web application_). Add `https://<project-ref>.supabase.co/auth/v1/callback` as an authorized redirect URI.
2. In Supabase, open **Authentication → Sign In / Providers → Google**, turn it on, and paste the client ID and secret.
3. In **Authentication → URL Configuration**, add `http://localhost:3000/auth/callback` (and your deployed site's `/auth/callback`) to the redirect URLs.
4. Set `NEXT_PUBLIC_AUTH_GOOGLE=true` in `apps/web/.env.local` and restart the dev server.

For the local stack, put the client ID and secret in `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` and `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` and set `enabled = true` under `[auth.external.google]` in `supabase/config.toml`.

The mobile app uses the same Google provider. It signs in through the phone's sign-in sheet and comes back to `akyatph://auth/callback`, so that address has to be allowed too:

1. In **Authentication → URL Configuration**, add `akyatph://**` to the redirect URLs.
2. Set `EXPO_PUBLIC_AUTH_GOOGLE=true` in `apps/mobile/.env` and restart Expo.

The app uses `akyatph://` even in Expo Go, because Supabase refuses return addresses with an IP address in them (Expo Go's `exp://192.168.…`). On iPhone the sign-in sheet catches the address itself, so this works in Expo Go. On Android it needs a development build.

### Password reset

The app and the website (`/reset-password`, linked from sign-in) reset passwords with a 6-digit code from the email, so it works wherever the hiker reads their email. Supabase's default reset email only has a link, so change it on the hosted project: **Authentication → Emails → Reset Password**, set the subject to `Your AkyatPH password reset code`, and paste the body of `supabase/templates/recovery.html` (it shows `{{ .Token }}`). The local stack picks the template up from `supabase/config.toml`.

Supabase's built-in email sender allows only a few emails an hour. Set up custom SMTP (**Authentication → Emails → SMTP Settings**) before real hikers use it.

Signed-in hikers change their email and password from the account page. A password change asks for the current one; accounts that only use Google can add a password there. An email change sends a confirmation link that lands on `/auth/confirm`; with Supabase's **Secure email change** on (the default), both the old and new address get one and both must be opened.

### Search and sharing

`/robots.txt` lets search engines into the public pages only, and `/sitemap.xml` lists Discover, every published trail, and the privacy notice. Links shared on Facebook, Messenger, and similar apps show a picture: the site's for most pages, and on trail pages the trail's photo, name, and basics. All of these build their links from `NEXT_PUBLIC_SITE_URL`, so set it to the deployed address in production. The pictures use Plus Jakarta Sans from `apps/web/assets/fonts`.

The privacy notice at `/privacy` lists `NEXT_PUBLIC_PRIVACY_EMAIL` as the contact for privacy requests. Set it once AkyatPH has a Data Protection Officer.

### Notifications

Database triggers write a notification when something happens that someone should hear about: hikers hear about payments, expired holds, cancellations and refunds, permit stages, certificate reviews, the end of their trip (with a prompt to review), and operator replies; operator teams hear about paid and cancelled bookings, certificates to review, new reviews, and new teammates; owners hear about verification decisions; admins hear about new operators. Nobody is notified about their own action, except the booking confirmation. They show at `/notifications` (and `/operator/notifications`), live through Realtime. The mobile app shows the same list behind the bell on Discover, Bookings, and Profile; operator and admin notifications open only on the website.

Each one is also emailed, unless the person turned email off on their account page. The `send-notification-emails` Edge Function sends through [Resend](https://resend.com); pg_cron asks it to send whenever an email is waiting, and drops any that waited over an hour. Until `RESEND_API_KEY` is set, waiting emails are skipped and notifications only show in the app. To turn email on:

```bash
pnpm exec supabase functions deploy send-notification-emails --use-api
pnpm exec supabase secrets set RESEND_API_KEY=<key from resend.com>
# Once you've verified a domain in Resend (until then Resend only delivers to your own address):
pnpm exec supabase secrets set NOTIFICATION_EMAIL_FROM="AkyatPH <notify@your-domain>" PUBLIC_SITE_URL=https://your-site
```

Then store the function's URL in Vault once (the `service_role_key` secret is the one the medical file purge already uses):

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-notification-emails', 'notification_emails_url');
```

On the hosted dev project the function is deployed and its URL is in Vault; only the Resend key is missing.

### Reviews

After a trip is completed, its booker can rate it from 1 to 5 stars from their booking page, with an optional note, and edit it later. Reviews show on the trail page with the reviewer's first name and last initial, and count toward the trail's and operator's ratings. Operators reply from `/operator/reviews`; admins hide abusive reviews (with a reason, logged) from `/admin/reviews`.

### Medical file purge

The `purge-medical-files` Edge Function deletes medical certificates `app_config.medical_retention_days` after the trip ends. pg_cron calls it daily at 03:00 Manila. Deploy it with `pnpm exec supabase functions deploy purge-medical-files --use-api`, then store its URL and the project's `default` secret key (**Project Settings → API Keys**) in Vault once, from the SQL editor:

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/purge-medical-files', 'purge_medical_files_url');
select vault.create_secret('<default secret key>', 'service_role_key');
```

The function only accepts the key its runtime holds as `SUPABASE_SERVICE_ROLE_KEY`, so after rotating the secret key, update the Vault copy with `vault.update_secret`. Each run's counts land in `net._http_response`.

### Saved trails and badges

Hikers save trails with the heart on Discover and trail pages in the app, or **Save trail** on the website, and find them on Profile under **Saved** and on the account page (`saved_trails`, readable and writable only by their owner). Both also add up finished trips: summits, kilometers and meters climbed (from each trail's elevation profile, jump-off to summit), and summit badges such as Cloud Chaser and Cordillera 3. The badge rules live in `packages/schemas/src/badges.ts` and are worked out from completed bookings, so nothing about them is stored. Discover's **Picked for you** suggests trails from what the hiker climbed and saved (`apps/mobile/src/lib/recommend.ts`).

### Community

The app's Community tab has the trail feed, Following, and hiking groups (migration `20261027000200_community.sql`).

- **Posts** are summit logs with up to four photos in the public `post-photos` bucket (shrunk on the phone, with EXIF and GPS removed). A post from the hiker's own completed booking shows as a verified summit. Anyone can read the feed; signed-in hikers post, like, and comment.
- **Privacy:** other hikers see a first name and last initial, a short bio, and follower counts. Summits, badges, and totals show on a public profile only when the hiker turns on **Show my climbs**. Phones, emails, and bookings never show.
- **Safety:** hikers report posts and block other hikers. A blocked hiker can't follow or comment, and the blocker stops seeing them. Admins review reports at `/admin/posts`, where they hide posts and verify or hide clubs; three reports hide a post until an admin looks at it.
- **Groups:** any hiker starts a club, open to all or by request. Owners and admins accept requests and pin upcoming departures, and the group page counts how many members booked each one (never who). If a club's last owner deletes their account, the longest-standing member takes over.
- Followers, comments, and group requests notify in the app (and by push), not by email.

### Push notifications

Every notification is also pushed to the phones its recipient turned on under **Profile → Notifications on this phone** (`push_tokens`, migration `20261027000300_push_notifications.sql`). pg_cron calls the `send-push-notifications` Edge Function each minute while a push waits; it sends through Expo's push service and forgets phones Expo says are gone. A push opens its screen when tapped.

To turn pushes on for the hosted dev project:

1. Give the app an Expo project ID once, signed in to Expo (it writes `extra.eas.projectId` into `apps/mobile/app.json`): `pnpm --filter @akyatph/mobile exec eas init`. Then restart Expo. In Expo Go, pushes reach iPhones; Android needs a build of the app.
2. The function is deployed. Store its URL in Vault once: `node --env-file-if-exists=.env.local scripts/db-vault-push-url.mjs` (or run `select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push-notifications', 'notification_pushes_url');` in the SQL editor).
3. Only if the Expo project turns on enhanced push security: `pnpm exec supabase secrets set EXPO_ACCESS_TOKEN=<token>`.

### Offline trail packs

**Save for offline** on a trail's page keeps its stops, elevation profile, upcoming trips with itineraries and meeting points, and reviews on the phone; with no signal, the page opens from that copy. Trails of trips booked in the next two weeks are saved automatically when Bookings opens. Packs hold public trail data only, never booking or hiker details. Profile lists them under **Offline trails**.

### Trip check-in alerts

Guides and staff check groups in at the jump-off, and now check the group out when everyone is back (the guide's trip screen in the app, or the trip page on the operator dashboard). Operators set **Back down by** on the trip form; without it, a trip is due back at 8:00 PM Manila on its last day. Two hours past that with a group checked in but not out, pg_cron (every 10 minutes, `alert_overdue_trips()`) alerts the operator's team, the trip's guide, and AkyatPH admins once, in the app, by email, and by push. Hikers' emergency contacts aren't AkyatPH users and aren't alerted.

### Deleting an account

Hikers delete their own account from the account page on the website or from Profile in the app (`delete_my_account()`). It erases the profile, reviews, saved trails, posts and their photos, comments, follows, group memberships, phones registered for push, plant finds and their photos, notifications, and team memberships, and the hiker details (names, birthdates, contacts, clearances) on their bookings. The bookings and payments stay, without a booker, for the operator's accounts. A paid trip that hasn't finished blocks it (cancel it first), and so does being an operator's only owner; `account_deletion_blockers()` lists what's in the way. Unpaid holds are cancelled. The apps delete the plant and post photos through the Storage API first, since SQL can't delete storage files; the deleted hikers' medical certificates no longer have a participant, so the daily medical file purge removes them.

### Payments

Hikers pay on PayMongo's hosted checkout with GCash, Maya, or a card ([ADR 0004](docs/adr/0004-payments-paymongo.md)). The `create-checkout` Edge Function opens a checkout for a held booking, and only PayMongo's webhook (`paymongo-webhook`) confirms it. A payment that lands after the hold ran out takes the seats back if they're still free. Some payments can't be applied: the seats are gone, the booking was already paid, or the amount is off. Those are kept and refunded, and the hiker is told.

Cancelling a paid booking refunds it in full, whether the hiker, the operator, or an admin cancels it, the trip is cancelled, or the permit is rejected. pg_cron asks `paymongo-refunds` to send each refund, and PayMongo's refund webhook marks the payment and the booking refunded. If PayMongo refuses a refund (past the payment method's refund window, for example), admins get a notification and refund it from the PayMongo dashboard.

While `app_config.payments_mode` is `mock` (the default), bookings pay through the test provider instead (`mock_pay()`), and both apps show "Test mode". To take payments through PayMongo:

1. Copy the secret key from the PayMongo dashboard's API keys page, and check that GCash, Maya, and cards are turned on. Test keys (`sk_test_…`) work right away with PayMongo's test payment methods; live keys need a verified business.
2. Deploy the functions and store the key:

   ```bash
   pnpm exec supabase functions deploy create-checkout --use-api
   pnpm exec supabase functions deploy paymongo-webhook --use-api
   pnpm exec supabase functions deploy paymongo-refunds --use-api
   pnpm exec supabase secrets set PAYMONGO_SECRET_KEY=<secret key>
   ```

3. Register the webhook once (in Git Bash), then store the `secret_key` from the response:

   ```bash
   curl https://api.paymongo.com/v1/webhooks -u "<secret key>:" -H "Content-Type: application/json" \
     -d '{"data":{"attributes":{"url":"https://<project-ref>.supabase.co/functions/v1/paymongo-webhook","events":["checkout_session.payment.paid","payment.refund.updated","payment.refunded"]}}}'
   pnpm exec supabase secrets set PAYMONGO_WEBHOOK_SECRET=<secret_key from the response>
   ```

4. Store the refund function's URL in Vault once (the `service_role_key` secret is the one the medical file purge uses):

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/paymongo-refunds', 'paymongo_refunds_url');
   ```

5. Set `PUBLIC_SITE_URL` to the website's address (the same as its `NEXT_PUBLIC_SITE_URL`) so the website's checkout comes back to the booking. Then turn PayMongo on from the SQL editor: `update public.app_config set payments_mode = 'live';`

For live payments, do steps 2 and 3 again with the live key.

### Analytics and payouts

`/operator/analytics` shows the whole team how trips sell, who checks in, and how hikers rate them, by month, trip, and trail (`operator_trip_stats()`).

When a trip completes, a payout is worked out from its paid bookings: what hikers paid, less AkyatPH's commission. Each operator's rate lives in `operator_terms` (10% to start; admins change it at `/admin/payouts`, and only trips that end afterwards use the new rate). Admins send the money outside the app, by bank transfer or e-wallet, then record the transfer reference at `/admin/payouts`; the operator's owners get a notification. Owners see their payouts at `/operator/payouts`; staff don't.

### Guides in the app

Operator staff give a guide app access from `/operator/guides`, which makes an 8-character code that works once, for 7 days. The guide enters it in the app under **Profile → Guide trips**. A code is used rather than a link because a link wouldn't open Expo Go, and a code can be read out or texted. Once a trip's permit names them, the guide sees it in the app with its paid hikers (names, ages, phones, emergency contacts, and clearance status; no birthdates, files, or payments) and checks groups in under the same rules as staff. They're notified when a permit names them, and the hiker list closes 3 days after the trip.

### Plant identification

The Flora tab names plants with [Pl@ntNet](https://my.plantnet.org) through the `identify-plant` Edge Function, which keeps the API key off the phone. The free plan allows 500 identifications a day for the whole app, so each hiker gets 30 (`claim_plant_identification()`). Create a key at my.plantnet.org, then store it and deploy:

```bash
pnpm exec supabase secrets set PLANTNET_API_KEY=<your key>
pnpm exec supabase functions deploy identify-plant --use-api
```

Until the secret is set, the function answers `503 not_configured`. Filipino names, the PH-endemic flag, and the descriptions come from the `public.flora` table, not Pl@ntNet.

## Local test accounts

Created by `supabase/seeds/02_accounts.sql`, local database only. All use the password `QFkdbMByhGa9UTEE`.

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
| `pnpm db:push:remote`            | Apply new migrations to the hosted dev database     |
| `pnpm db:test:remote`            | Run the pgTAP tests on the hosted dev database      |
| `pnpm db:seed:remote`            | Load trails and trips into the hosted dev database  |
| `pnpm db:grant:remote`           | Make an account an operator owner or admin there    |
| `pnpm db:types:remote`           | Regenerate TypeScript types from the hosted schema  |
