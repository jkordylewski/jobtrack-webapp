# jobtrack-webapp

[github.com/jkordylewski/jobtrack-webapp](https://github.com/jkordylewski/jobtrack-webapp)

A multi-tenant job application tracker — Node/TypeScript/Express API backed by
PostgreSQL, with a Svelte frontend. Built as a learning project to go deep on
backend/architecture fundamentals (see `ARCHITECTURE.md` for how the system
is actually put together).

This is V3: builds on V2's production-readiness work (sessions, rate
limiting, email verification + password reset, CI) by adding the AI-powered
job-fit analysis feature — for an application with a job description and a
user's saved career facts, Claude does an evidence-based gap analysis
(coverage per requirement, talking points, a plain gap summary), paired with
a separate deterministic ATS keyword score. Analysis runs asynchronously on
a background job queue, not inline in the request, and is capped at 10 runs/
user/day as a cost control.

## Prerequisites

- Node.js 22+
- PostgreSQL (local install, e.g. via Homebrew)
- Redis (local install, e.g. via Homebrew) — used for sessions, rate
  limiting, and the analysis job queue
- A [Resend](https://resend.com) account + API key (for sending verification
  and password-reset emails)
- An [Anthropic](https://console.anthropic.com) API key (for the AI job-fit
  analysis feature)

## Setup

1. Install dependencies:
   ```bash
   npm install
   npm install --prefix client
   ```
2. Create a local database and apply the migrations in order:
   ```bash
   createdb jobtrack_v2_dev
   for f in migrations/*.sql; do psql -d jobtrack_v2_dev -f "$f"; done
   ```
3. Create a `.env` file in the project root:
   ```
   DATABASE_URL=postgres://<you>@localhost:5432/jobtrack_v2_dev
   SESSION_SECRET=<any random string>
   REDIS_URL=redis://localhost:6379
   RESEND_API_KEY=<your Resend API key>
   APP_URL=http://localhost:5173
   ANTHROPIC_API_KEY=<your Anthropic API key>
   ```
   A few more vars are optional — see `.env.example` for the full list
   (`SENTRY_DSN` for error tracking, `CORS_URL` to override the allowed
   frontend origin, `ADMIN_EMAIL` to get notified on new signups). Nothing
   breaks locally if they're left unset.
4. Run the local bootstrap script once per checkout. It generates a
   `LOCAL_DEV_KEY` and appends it to `.env` — the server checks for this on
   startup and won't boot without it.
   ```bash
   npx tsx scripts/bootstrap.ts
   ```
5. Make sure Postgres and Redis are both running locally.

## Running it

Two processes, in separate terminals:

```bash
npm run dev              # backend, http://localhost:3000
npm run dev --prefix client   # frontend, http://localhost:5173
```

There's no separate worker process to start — the AI analysis job queue's
worker runs in the same backend process as the API (see `ARCHITECTURE.md`).

## Testing

```bash
npm test
```

Runs against a separate database (`jobtrack_v2_test`) and a separate Redis
logical database, so it never touches your dev data — see `vitest.config.ts`.
You'll need to create and migrate that database the same way as above, just
with `jobtrack_v2_test` as the name.

CI (`.github/workflows/ci.yml`) runs the same type-check + test suite on every
push, against fresh Postgres/Redis service containers.

## Deployment

`ANTHROPIC_API_KEY` and `RESEND_API_KEY` need to be set on whatever host runs
this in production too — it won't read your local `.env` — see
`ARCHITECTURE.md` for how the build/deploy pipeline and production
session/cookie handling work.
