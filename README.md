# Work Hour Tracker

A mobile-first Progressive Web App for logging work hours and earnings, built for massage therapists and other part-time workers who get paid by more than one shop.

**Live:** https://work-hour-tracker.fly.dev · In daily use by 5+ workers since early 2026

<!-- Add 2–3 screenshots here, e.g. ![Dashboard](docs/dashboard.png) -->

## Why I built it

Friends working at several massage shops were tracking hours, commissions, and tips in notebooks and spreadsheets. Every shop pays differently — hourly or commission, settling on fixed days, at month end, or every two weeks — so working out "what should I be paid this period?" was tedious and error-prone. This app makes logging a shift take a few taps and does the math for each shop's pay rules.

## Features

- **Multiple workers per account** — one person can manage records for several family members or coworkers
- **Flexible pay rules per shop** — hourly rates per service type, or a commission rate on the service amount; cash and card tips tracked separately
- **Settlement periods** — fixed settlement days (e.g. the 8th and 23rd), month end, or a repeating N-day cycle; stats can be filtered by period
- **Stats and charts** — totals by shop, earnings with/without tips, weekly and monthly trend lines
- **Daily push reminders** — Web Push notifications to log hours, scheduled per user time zone
- **Installable PWA** — home-screen install on iOS and Android, offline caching, and an in-app prompt when a new version is deployed
- **English and Traditional Chinese** UI, CSV export, Google sign-in

## Tech stack

| Layer         | Tools                                                                                          |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Frontend      | React 19, TypeScript, Vite, Tailwind CSS, shadcn/ui (Radix), TanStack Query, Recharts, i18next |
| API           | tRPC (end-to-end types) with Zod input validation, Express                                     |
| Data          | PostgreSQL, Drizzle ORM and migrations                                                         |
| Auth          | Google OAuth 2.0, signed JWT session cookies                                                   |
| Notifications | Web Push (VAPID), Upstash QStash for scheduled reminders                                       |
| Testing       | Vitest                                                                                         |
| DevOps        | Docker (multi-stage build), GitHub Actions CI/CD, Fly.io                                       |

## Architecture

```
client/   React SPA (pages, components, i18n, service worker in public/sw.js)
server/   Express + tRPC API
  routers.ts           tRPC procedures (shops, records, stats, settings)
  db.ts                Drizzle queries
  _core/               auth, push reminders, settlement-period logic
shared/   Types and constants used by both client and server
drizzle/  Schema and SQL migrations
```

The client calls the server through tRPC, so API inputs and outputs are type-checked end to end. Settlement-period calculation lives in `server/_core/settlementUtils.ts` and is covered by unit tests.

Reminders can run two ways: an in-process scheduler, or — when `QSTASH_TOKEN` is set — one-off QStash jobs that call back into the app. The second lets the Fly.io machine stop when idle and still send reminders on time.

## Getting started

Requirements: Node 22, pnpm 10, Docker.

```bash
pnpm install
cp .env.example .env          # fill in values
docker compose up -d          # local PostgreSQL
pnpm db:push                  # apply migrations
pnpm dev                      # http://localhost:3000
```

In development a demo user is signed in automatically; set `DISABLE_DEV_FALLBACK=true` to test Google sign-in.

| Command                     | What it does                         |
| --------------------------- | ------------------------------------ |
| `pnpm dev`                  | Start the dev server with hot reload |
| `pnpm check`                | Type-check                           |
| `pnpm test`                 | Run unit tests                       |
| `pnpm build` / `pnpm start` | Production build and server          |
| `pnpm generate-vapid`       | Generate Web Push keys               |

## CI/CD

Every push and pull request runs type-checking, tests, and a production build in GitHub Actions. Pushes to `main` that pass are deployed to Fly.io with `flyctl deploy`.

## How it was built

I designed and built this app with AI coding tools (Manus for the initial scaffold, then Cursor). I set the requirements, data model, and pay rules with the people using it, reviewed and tested the generated code, and shipped changes based on their feedback.

## License

MIT
