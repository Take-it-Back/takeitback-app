# Take it Back: Repo Instructions

@docs/STANDARD.md

The shared standard above applies in full. This file adds what's specific to Take it Back.
Where the two disagree, this file wins.

## What this app is

Helps people fight unfair medical bills, insurance denials, landlord problems and debt collectors: snap the
letter, get their rights in plain words, send a ready letter, and track every deadline. B2C, free with a paid
Premium plan and one-off case passes.

## Where things run

| Surface | URL | Vercel project (team Take it Back) | Folder |
|---|---|---|---|
| Marketing site | takeitback.app (redirects to www.takeitback.app) | `takeitback-site` | repo root (one Next.js app; `middleware.ts` routes by host) |
| App | app.takeitback.app (signed-in app under `/app`) | `app` | repo root |
| Admin | admin.takeitback.app (forwards to `/app/admin`) | `takeitback-admin` | repo root |
| Phone app | iPhone: Capacitor shell (`ios/`), not yet in the store; Android: `android/` | no EAS project | repo root |

- **GitHub:** `Take-it-Back/takeitback-app`
- **Supabase project:** `uzogyqreputvggefnxiy` (us-west-2). Never point this app at any other project.
- **Email from:** hello@takeitback.app (Resend; DKIM present; DMARC is `p=none`)
- **Stripe account:** Take it Back (test mode until live mode is switched on; see roadmap)
- **RevenueCat project:** none. iPhone purchases go through StoreKit (`lib/apple.ts`, `billing_apply_apple`) and Android through Play Billing (`lib/googleBilling.ts`, `billing_apply_google`); Stripe uses `billing_apply`. All write the plan columns on `profiles`
- **PostHog `app` value:** `takeitback`
- **Supabase plan:** Free (not confirmed from here; `docs/runbooks.md` asks for Pro). **Backups:** backup workflow (`.github/workflows/backup.yml`, daily, restores into a fresh database and compares row counts). **Last test restore:** never (the workflow is waiting on its two secrets)
- **Paying customers yet:** no (1 Premium account, not paid through any store; 17 free), so no staging

**Before going live:** the app must pass `docs/LAUNCH-CHECK.md` (every item PASS or N/A with a reason), with results saved to `docs/LAUNCH-REPORT.md`. Run it again before every major release.

## Where this app differs from the standard

| Gap | Now or later |
|---|---|
| Backups were missing | Fixed 11 Dec 2026: workflow added, waiting on `SUPABASE_DB_URL` and `BACKUP_PASSPHRASE` |
| Not a pnpm and Turborepo monorepo; one Next.js app at the root | Later: roadmap ("Monorepo cutover", "Phase 2: monorepo layout") |
| Vercel projects are `app` / `takeitback-site` / `takeitback-admin`, all built from the root | Later, with the monorepo |
| Phone app is a Capacitor shell, not Expo; no EAS project | Later: roadmap ("Phase 3: replace the Capacitor phone app with Expo") |
| Phone purchases call StoreKit and Play Billing directly, not RevenueCat | Later: roadmap ("Move phone purchases to RevenueCat") |
| Subscription state lives on `profiles` columns, not a separate entitlement table | Later, with RevenueCat |
| CI has no ESLint step (no ESLint config or package) and no Vitest; tests are `node --test` | Later: roadmap |
| Code still falls back to `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` (`lib/supabase/keys.ts`) | Later: roadmap ("Finish the move to the new Supabase keys") |
| `daily-reminders` runs twice a day: pg_cron calls the edge function and Vercel Cron calls `/api/cron/daily-reminders`, both at 18:30 UTC. `last_reminded_on` stops double sends | Later: roadmap (retire the pg_cron job once Vercel Cron is confirmed) |
| Email templates are TypeScript strings (`lib/emails/templates.ts`), not React Email | Later |
| No Maestro tests for the phone app | Later, with Expo |
| Secret-checked billing and cron functions (`p_secret`) are callable through the API (advisor warnings) | Deliberate: each checks `BILLING_SECRET` or `CRON_SECRET` first |
| Admin audit trigger had a mutable search_path | Fixed 11 Dec 2026 (`20261211220000_audit_trigger_search_path.sql`) |
| `pg_net` installed in `public`; leaked-password protection off | Later: roadmap |

Already on the standard: RLS on every table with an RLS check in CI, Sentry, PostHog with `app`, GA4,
uptime checks (GitHub every 30 minutes and a database uptime tick), Vercel Cron routes checking `CRON_SECRET`,
Zod checks on every route, Node 24.

## Data model

`profiles` (one per auth user; plan, plan_status and the Stripe, Apple and Google billing ids) → `cases` →
deadlines, letters, files (private `case-files` bucket), case shares and helpers. `case_passes` unlock one case
for 60 days. Support: tickets and messages (`support_*` functions). Admin: `admin_roles`, `admin_audit_log`
(append-only), `campaigns`, `roadmap_items`, `app_daily_metrics`, `marketing_spend_daily`. RLS helpers:
`is_case_owner(case)`, `is_case_helper(case)`, `case_premium(case)`.

## Plans and pricing

- **Free:** 3 scans a month, general rules.
- **Premium:** $14.99 a month or $59 a year (free trial on yearly only). **Case pass:** $24.99 for one case, 60 days.
  Add-ons: certified mail $8.99, fax $1.99.
- Prices live in `lib/plan.ts`; Apple and Google product ids are `NEXT_PUBLIC_APPLE_PRODUCT_*` and `NEXT_PUBLIC_GOOGLE_PRODUCT_*`.

## Key events (PostHog)

`signed_up`, `signed_in`, `onboarding_completed`, `activated`, `key_action`, `paywall_viewed`, `trial_started`,
`subscribed`, `subscription_canceled`, `invite_sent`, `feedback_sent`, `signed_out`, `account_deleted`.
The list lives in `lib/product-events.ts`.

## Things to watch out for

- Not legal advice: deadline rules in `lib/rules.ts` and `lib/state-law/` are plain-language defaults waiting on a
  lawyer's review. Never present them as reviewed.
- Medical bills hold health details: see `docs/breach-response.md`, the health data policy and the consent flows
  before touching sharing or retention.
- Billing, case passes and mail/fax status change only through database functions that check `BILLING_SECRET`.
  The web app talks to Supabase as the signed-in person; the secret key is used only for forwarded email.
- Database changes: `docs/runbooks.md`. Migrations applied through the Supabase connector get a clock-time
  version; rename the ledger row to the file's version afterwards.
- `npm run test:e2e` runs against the live site with "ZZ test" data; clean up afterwards.
- The roadmap doc "Take it back — Roadmap to fully functional" was pulled into `roadmap_items` on 11 Dec 2026;
  the admin roadmap is now the one to keep current.
