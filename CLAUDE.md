# jobtrack-webapp

## What this is

A learning project for Jan, separate from `../jobsearch` (a local-only, zero-dependency
static-dashboard job-tracking tool) but informed by it. The goal: turn the *idea* behind
that tool into a real multi-tenant web app — multiple separate users, each with private
data — while Jan learns backend and architecture fundamentals along the way. He already
knows frontend well; the learning focus is backend/architecture, not UI.

This is not a port of the jobsearch codebase. It's a fresh build. `../jobsearch/template/*.mjs`
(the fit-score/fit-dashboard scripts) and the `meta.md`/`fit.md`/`keywords.json`/`ats-score.json`
shapes used there are useful prior art to reference later when designing the database schema
(they show what fields/data a job-application-tracking tool actually needs), nothing more.

## How to work with Jan on this

- **Teaching style: pair-program.** Jan writes code too — don't just hand over finished
  files for anything that's a genuine learning moment. Explain a concept, write a small
  example or the "first" instance of a pattern, then hand him a concrete next piece to
  write himself. Review what he writes before moving on; call out both what's correct and
  any real design issues (don't rubber-stamp).
- **Don't build ahead of what's been asked.** Jan explicitly does not want things built
  for him preemptively — only do the next concrete thing once he's asked for it or agreed
  to move to it.
- Jan has "some exposure" to backend work (tutorials, consuming APIs from the frontend
  side) but hasn't built/owned a backend himself before this project.
- When something breaks, prefer explaining the actual root cause (e.g. a stale background
  process still holding a port) over just fixing it silently — these are real lessons.

## Stack decisions already made

- **Node.js + TypeScript + PostgreSQL.** Deliberately chosen to build on Jan's existing
  TypeScript fluency rather than switching ecosystems.
- **Express** for the API framework (most commonly asked-for in the postings Jan's been
  scouting in `../jobsearch`, and the simplest mental model to start from).
- Package manager: npm. `"type": "module"` (ESM) throughout.
- Dev loop: `tsx watch src/server.ts` (no manual build step during development).
- Deployment target: **Railway or Render** first (low-friction managed Postgres + HTTPS),
  with AWS as a deliberate *later* exercise — Jan's scouted job postings repeatedly named
  "AWS/GCP experience" as a gap, so a real AWS deploy is planned specifically to close that,
  not just to use the cheapest option forever.
- Git: same workflow as `../jobsearch` globally — **never commit straight to `main`**; work
  happens on a persistent `claude` branch, Jan merges to `main` himself when ready. Private
  GitHub repo already exists: https://github.com/jkordylewski/jobtrack-webapp

## Scope: MVP vs. stretch goal

The jobsearch tool's functionality splits into two very different halves:

- **Mechanical half (the actual MVP for this app)**: tracking postings, statuses, comp
  data, and literal ATS keyword matching (deterministic string matching — see
  `../jobsearch/template/fit-score.mjs` for the reference logic). Pure CRUD + business
  logic, no AI involved.
- **AI-powered half (deliberate stretch goal, later)**: the gap analysis against career
  facts that Claude currently does conversationally in `../jobsearch`. Turning that into a
  product feature means calling an LLM API from the backend — async jobs, cost control,
  prompt design, rate limiting. Don't pull this into scope until the CRUD foundation
  (auth, data model, core API) is solid.

## Architecture principle: multi-tenant from day one

Because this app will have multiple separate users with private data, every table that
holds user data must carry a `user_id` foreign key from its very first migration, and every
query must be scoped to the logged-in user — no exceptions, and no "add that check later."
Retrofitting tenant isolation after the fact is one of the most common ways real apps leak
one user's data to another. Postgres Row-Level Security is planned as a second line of
defense on top of application-level checks, not a replacement for them.

## Progress so far

- **Milestone 1 (done, committed `89a64ca`)**: raw Node `http` module server, hand-rolled
  method+path routing (`/` and `/health`), status codes, headers, `res.end()`, reading
  `PORT` from an environment variable. Built before any framework, specifically so Jan
  would see what Express abstracts before using it.
- **Milestone 2 (done, committed `ca03834`, pushed to `origin/claude`)**: converted to
  Express (`app.get`, `app.use` as 404 fallback, `res.status().json()`). Added
  `GET /applications/:id` to introduce `req.params` (always strings — URL segments are
  text, never auto-converted). Fixed the response to return `{ id }` (structured JSON)
  instead of embedding the id in a human-readable message string, once the point was made
  that responses meant for code to consume need structured fields, not sentences.
- Learned along the way: a stale backgrounded `tsx watch` process from Milestone 1 was
  never stopped and silently fought a second instance over port 3000 — first real
  "why is my server behaving weirdly" debugging lesson (check `lsof -i :<port>` before
  assuming the code is wrong).

## Next planned step

A `POST` route — the first time Jan will need to read a request body — as the stepping
stone toward real signup/login endpoints (auth is the next major milestone after that).

## Reference: the fuller learning roadmap (not yet all committed to, revisit as we go)

Node fundamentals → Express (done) → data modeling in Postgres (multi-tenant from day 1)
→ auth (password hashing, sessions vs. JWT, authn vs. authz) → core CRUD API scoped per
user → reconnecting a frontend (SPA calling the API vs. server-rendered — not yet decided)
→ security hardening (input validation, secrets management, dependency auditing) → testing
(Vitest, supertest) → deployment (Railway/Render, then AWS) → stretch: LLM-powered gap
analysis as an async backend feature.

### Deferred decisions / future exercises

- **Split frontend/backend into two Railway services.** First deploy uses Express
  serving the built Svelte frontend as static files (single service, single origin, no
  CORS/cookie complications). A deliberate follow-up exercise once that's working: split
  into two separate Railway services (API + static frontend), each on its own subdomain.
  This forces dealing with a real production wrinkle skipped by the single-service setup
  — two different Railway subdomains are genuinely different *sites*, not just different
  origins the way `localhost:3000`/`:5173` are, so session cookies need
  `SameSite: "none"` + `Secure: true` (plus correct proxy/HTTPS handling) to keep working
  cross-site at all.
- **Query builder or ORM.** Deliberately started with the raw `pg` driver and hand-written
  SQL to learn the fundamentals before any abstraction hides them. Revisit moving to a
  query builder (Drizzle/Knex) or full ORM (Prisma, which Jan already has some
  familiarity with) once that foundation feels solid.
- **Session store.** `express-session`'s default `MemoryStore` keeps sessions only in the
  running process's memory — fine for local dev, not production-appropriate. Move to a
  Postgres- or Redis-backed store before relying on the deployed app for real: as-is,
  every Railway restart/redeploy/scale event silently logs every user out.
- **Sequential integer ids.** Fine for now because authorization is enforced by
  `WHERE user_id = ...` ownership checks, not by ids being hard to guess. Revisit (e.g.
  UUIDs) only if this becomes a public-facing multi-tenant product, where a sequential id
  would leak user/row counts and growth rate to anyone probing the API.
- **Upgrade off `postgresql@14`.** Homebrew flagged it as deprecated upstream, disabled
  2026-11-30 — not far off. Move the local dev Postgres to a current major version (e.g.
  `postgresql@16`) before that date.
