# Architecture

## Backend structure

- `src/app.ts` builds and exports the Express `app` — every middleware and route
  lives here, but it never calls `.listen()`. This makes `app` importable both by
  the real entry point and by tests, without either one accidentally binding a
  real network port.
- `src/server.ts` is the entry point: import `app`, call `app.listen(PORT)`. It's
  the only file that knows about ports at all.
- `src/db.ts` holds one shared `pg` connection `Pool`, built from `DATABASE_URL`.
  Every route imports this same pool rather than opening its own connections.
- `src/worker.ts` is started purely as an import side effect in `src/server.ts`
  (`import "./worker.js"` — the module calls `new Worker(...)` at load time) —
  there's no separate worker entry point or deployable service. See "AI
  job-fit analysis" below.
- Everything else gets one small, single-purpose module: `email.ts` (Resend),
  `redis.ts` / `queue.ts` (two separate Redis clients — see that section),
  `anthropic.ts` / `atsScore.ts` (the analysis itself), `tokens.ts`
  (verify/reset token generation+hashing), `rateLimiters.ts`, `limits.ts`,
  `logger.ts`, `instrument.ts` (Sentry).

## Data layer

Four tables, all UUID-keyed (`gen_random_uuid()`, not serial integers):
`users` (email, bcrypt-hashed password, name, `career_facts`), `applications`
(company, job_title, job_url, job_description, a `CHECK`-constrained
`status`, an `analyzed` flag), `tokens` (email verification / password
reset, single-use via `used_at`), and `application_analyses` (one row per
AI analysis run — status, the model's coverage table, the separately
computed ATS score, token usage). `applications.user_id` and
`tokens.user_id` are required foreign keys to `users`, and
`application_analyses.application_id` to `applications`, all
`ON DELETE CASCADE`.

The multi-tenant rule baked into nearly every query: `WHERE user_id = $1` (or
combined with the row's own `id` for single-row operations). That's what actually
prevents one user from reading or modifying another's data — not the session, not
routing, just that `WHERE` clause being present everywhere.
`application_analyses` has no `user_id` column of its own, though — ownership
flows through a join on `application_id` instead, one level deeper than
everywhere else.

Schema changes are plain numbered SQL files in `migrations/`, applied by hand with
`psql` against whichever database you're targeting (dev, test, or production) — no
migration framework, and nothing tracks which files have already run against a
given database. Currently a single consolidated `001_initial_schema.sql` — the
early per-change files were squashed once the schema settled, since there was
no tracking table whose state they'd disturb.

## Auth

Session-based, not JWT: `express-session` sets a signed `connect.sid` cookie; the
actual session data (`{ userId: ... }`) lives server-side, currently in process
memory. **Known limitation**: this is lost on every restart or redeploy.

`requireAuth` is a small middleware checking `req.session.userId` before any
protected route's handler runs.

Passwords are bcrypt-hashed, never returned in any response. Login intentionally
returns an identical `401` for "wrong password" and "unknown email," so the API
can't be used to discover which emails have accounts.

## Validation

Zod schemas plus one `validateBody(schema)` middleware factory, replacing
hand-rolled `if (!x) return res.status(400)` checks. Create and update use
*separate* schemas where their actual requirements differ (e.g. `status` is
required to update an application, but doesn't exist yet to create one).

## AI job-fit analysis

`POST /applications/:id/analyze` doesn't call Claude inline — it inserts a
`pending` `application_analyses` row, enqueues a BullMQ job (`src/queue.ts`,
backed by its own `ioredis` connection — BullMQ can't share the `redis`
package client already used for sessions/rate-limiting), and returns `202`
immediately. The `Worker` in `src/worker.ts` picks the job up and does the
actual work:

1. Loads the application's `job_description` and the user's `career_facts`.
2. Calls Claude (`src/anthropic.ts`) with a forced tool call
   (`tool_choice: { type: "tool", name: "submit_analysis" }`) so the response
   is always structured, then validates it against a Zod schema rather than
   trusting the model's output shape blindly.
3. Computes two numbers server-side instead of asking the model for them:
   `coverage_pct` (requirements with real evidence vs. total) and a
   deterministic ATS keyword score (`src/atsScore.ts` — case-insensitive
   substring match of the model's own `extracted_keywords` against
   `career_facts`). Same judgment-vs-mechanical split the analysis prompt
   itself follows: let the model judge fit, but never trust it to grade its
   own keyword coverage.
4. Writes the result back and marks the application `analyzed`.

Failures inside the job are caught and written to the row as `status =
'failed'` rather than rethrown — BullMQ would otherwise retry a failed job
automatically, and a paid API call that failed once (bad input, a transient
error) is likely to fail again. The row always ends up in a terminal state
either way; the user can just hit "analyze" again.

`DAILY_ANALYSIS_LIMIT` (`src/limits.ts`, currently 10) caps requests per user
per day, checked against actual `application_analyses` rows from the last 24
hours before a job is even enqueued — a real business rule tied to paid-API-
call rows, distinct from the IP-keyed `express-rate-limit` middleware
(`src/rateLimiters.ts`) that protects pre-auth routes like `/login` from abuse.

## Frontend

One Svelte component (`client/src/App.svelte`), no client-side router — it's all
conditional rendering off local state, not real URL-based pages.

`API_BASE_URL` is environment-aware: an absolute `localhost:3000` URL in dev
(Vite's dev server runs on a separate port, 5173), but empty/relative in a
production build — because in production, Express serves the built frontend
itself, so the API is same-origin and a relative path just resolves correctly.

## Dev vs. production, structurally

- **Dev**: two separate processes — `tsx watch` on :3000, Vite's dev server on
  :5173 — bridged by CORS (`credentials: true`, explicit allowed origin) so the
  session cookie can cross that boundary.
- **Production**: one process. `npm run build` builds the Svelte app to static
  files, then compiles the backend; the compiled server serves those static files
  itself via `express.static`. One origin, no CORS needed at request time at all.

## Testing

Vitest + supertest exercise the real `app` object in-process (no port bound)
against a dedicated `jobtrack_test` database, with a `beforeEach` hook that
truncates tables for isolation between tests. Test files run sequentially
(`fileParallelism: false` in `vitest.config.ts`) since they share one physical
database — running them in parallel causes cross-file race conditions (one file's
truncation wiping rows another file's test is still relying on).

## Observability

`src/instrument.ts` must be the very first import in `src/server.ts` —
Sentry needs to patch Node's internals before anything else imports or uses
them. `Sentry.setupExpressErrorHandler(app)` is registered after every route
but before the final error-handling middleware, so it actually sees what
they throw. With no `SENTRY_DSN` set (local dev, tests), the SDK is just a
no-op — nothing gets sent anywhere.

Logging is `pino` (`src/logger.ts`): raw JSON in production (what a real log
platform wants), reformatted through `pino-pretty` everywhere else, since
nobody's reading raw JSON off a local terminal.

## Deployment

Hosted as two services in one project: `api` (this repo, built from `main`)
and a managed Postgres instance. `DATABASE_URL` on `api` references the
Postgres service's connection string via the host's own variable
templating, so if Postgres's credentials ever rotate, `api` picks up the
change automatically. `SESSION_SECRET`, `RESEND_API_KEY`, and
`ANTHROPIC_API_KEY` are set directly on the `api` service — unlike
`DATABASE_URL`, nothing wires these to another service automatically.

The session cookie uses `cookie: { secure: "auto" }` with `app.set("trust proxy", 1)`,
so it gets the `Secure` flag in production, behind the host's HTTPS-terminating
proxy, but not on local plain-HTTP dev, without needing an explicit
environment check.