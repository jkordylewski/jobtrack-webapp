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

## Data layer

Two tables: `users` (email, bcrypt-hashed password, name) and `applications`
(company, job_title, job_url, a `CHECK`-constrained `status`), with
`applications.user_id` as a required foreign key to `users`, `ON DELETE CASCADE`.

The multi-tenant rule baked into nearly every query: `WHERE user_id = $1` (or
combined with the row's own `id` for single-row operations). That's what actually
prevents one user from reading or modifying another's data — not the session, not
routing, just that `WHERE` clause being present everywhere.

Schema changes are plain numbered SQL files in `migrations/`, applied by hand with
`psql` against whichever database you're targeting (dev, test, or production) — no
migration framework.

## Auth

Session-based, not JWT: `express-session` sets a signed `connect.sid` cookie; the
actual session data (`{ userId: ... }`) lives server-side, currently in process
memory. **Known limitation**: this is lost on every restart, which is why a Railway
redeploy logs everyone out right now — see "Deferred decisions" in `CLAUDE.md`.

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

## Deployment

Railway hosts two services in one project: `api` (this repo, built from `main`)
and a managed `Postgres`. `DATABASE_URL` on `api` references the Postgres
service's connection string dynamically (`${{Postgres.DATABASE_URL}}`), so if
Postgres's credentials ever rotate, `api` picks up the change automatically.
`SESSION_SECRET` is a separately generated production value.

The session cookie uses `cookie: { secure: "auto" }` with `app.set("trust proxy", 1)`,
so it gets the `Secure` flag on Railway's HTTPS but not on local plain-HTTP dev,
without needing an explicit environment check.

See `CLAUDE.md`'s "Deferred decisions / future exercises" section for architecture
choices made deliberately simple for now (raw SQL over an ORM, sequential ids,
single-service deploy over a two-service split, in-memory session store) along
with the reasoning for revisiting each one later.
