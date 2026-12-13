# IPL Bid Wars — Environment Setup & Separation Guide

## 1. Environment Separation Strategy

IPL Bid Wars uses three strictly separated environments:

| Environment | Purpose | Database Target | How Configured |
|---|---|---|---|
| **Local Development** | Feature work, local Next.js (`npm run dev`), local Socket.IO (`npm run socket:dev`) | Dedicated Neon `dev` branch (never `production`) | `.env.local` (gitignored) |
| **Automated Testing** | Vitest integration suite (`npm test`) | Ephemeral in-memory **PGlite** (`tests/helpers/test-db.ts`) | `setTestDatabase()` in test setup; zero Neon network calls |
| **Preview (Vercel)** | PR verification against isolated branch | Neon preview branch | Vercel Preview environment variables |
| **Production (Vercel)** | Live `iplbidwars.vercel.app` traffic | Dedicated Neon `production` / `main` branch | Vercel Production environment variables |

> [!CAUTION]
> **Audit Finding:** At the start of Phase 1, `.env.local` in the local workspace was found pointing to `NEON_BRANCH=production` (same Neon host, branch ID, and database as `.env.vercel.production`). Do **not** run `db:push`, `db:seed`, `db:migrate`, or manual data edits locally until `.env.local` is repointed to a non-production Neon branch.

---

## 2. Database Connection Variables

### `DATABASE_URL` (Pooled — Application Runtime)
- **Used by:** Next.js API routes, server components, and the Socket.IO server via `src/db/index.ts` (`getDb()` -> `getNeonPostgresUrl()`).
- **Requirement:** Must be the Neon **PgBouncer pooled** connection string (`ep-...-pooler.<region>.aws.neon.tech`) with `?sslmode=require`.
- **Why:** Serverless functions and bursty HTTP requests require PgBouncer pooling to prevent exhausting Postgres connection limits.

### `DATABASE_URL_UNPOOLED` (Direct — Migrations & Exports)
- **Used by:** `drizzle-kit migrate` (`drizzle.config.ts`), `pg_dump` / `pg_restore`, and administrative DDL tasks (`getNeonPostgresUnpooledUrl()`).
- **Requirement:** Must be the Neon **direct (unpooled)** connection string (hostname **without** `-pooler`) with `?sslmode=require`, pointing to the **exact same Neon branch and database name** as `DATABASE_URL`.
- **Why:** PgBouncer transaction pooling does not support session-level state or DDL locking behavior required reliably by migration tools and `pg_dump`.

### Supporting Neon & Application Variables
| Variable | Required In | Purpose |
|---|---|---|
| `NEON_BRANCH` | Optional / Recommended | Branch label (`dev`, `preview`, `production`) used for environment-separation warnings and health metadata |
| `NEON_BRANCH_ID` | Optional | Neon branch ID (`br-...`) |
| `SESSION_SECRET` | **Production Required** (>= 16 chars; 32+ recommended) | Signs guest Socket.IO tokens and admin session cookies |
| `ADMIN_ACCESS_KEY` | **Production Required** (>= 8 chars; 16+ recommended) | Protects `/admin/players`, `/admin/ops`, `/api/players` mutations, `/api/admin/ops` |
| `INTERNAL_API_SECRET` | **Production Required** | Authenticates Next.js API -> Socket.IO `/internal/emit` |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Optional | Neon Object Storage (`uploads` private bucket) |
| `NEXT_PUBLIC_SOCKET_URL`, `SOCKET_SERVER_INTERNAL_URL`, `SOCKET_PORT`, `CORS_ORIGIN` | Web / Socket | Multiplayer Socket.IO URLs and allowed origins |

---

## 3. Built-in Safeguards

1. **Git Ignore Enforcement (`.gitignore`):** `.env*` is gitignored, with only `!.env.example` tracked. Never force-add `.env.local`, `.env`, or `.env.vercel.production`.
2. **Schema-Validated Env Parsing (`src/lib/neon-env.ts`):**
   - `parseEnv(neonProjectConfig, ...)` validates required variables via `@neon/env`.
   - `validateDatabaseEnvironment()` verifies:
     - `DATABASE_URL` uses a pooled endpoint (`-pooler`) when targeting Neon.
     - `DATABASE_URL_UNPOOLED` uses a direct endpoint (no `-pooler`).
     - Both URLs share the same database name and Neon endpoint base (no cross-branch split).
     - Flags a configuration warning if a non-production runtime (`NODE_ENV !== 'production'`) targets `NEON_BRANCH=production`.
3. **Drizzle Pooler Warning (`drizzle.config.ts`):** Prefers `DATABASE_URL_UNPOOLED` and emits a clear warning if Drizzle Kit is about to run against a `-pooler` URL or without credentials.
4. **Production Seed Guard (`src/db/seed-players.ts`):** `npm run db:seed` refuses to write when `NEON_BRANCH=production` unless explicitly overridden with `ALLOW_PRODUCTION_SEED=true` (or `--allow-production`).
5. **Secret-Free Diagnostics (`npm run db:check`):** Never prints passwords, full URLs, tokens, or secret values.

---

## 4. Manual Configuration Required for a New or Separated Database

### A. Separate Local Development from Production (Recommended Immediate Action)
1. Authenticate with Neon CLI (`neon auth`) or open Neon Console.
2. Create a development branch from your baseline (or a new Neon project):
   ```bash
   neon branches create --name dev
   ```
3. Pull or copy the `dev` branch connection strings into `.env.local`:
   - `DATABASE_URL` = pooled (`-pooler`) connection string for `dev`
   - `DATABASE_URL_UNPOOLED` = direct connection string for `dev`
   - `NEON_BRANCH=dev`
   - `NEON_BRANCH_ID=<dev-branch-id>`
4. Verify separation safely (read-only, zero secrets printed):
   ```bash
   npm run db:check
   ```

### B. Configuring a Brand-New Production Neon Database (When Ready)
1. Provision a new Neon project (or clean production branch) in Neon Console with PITR / history retention enabled.
2. Obtain from Neon Console:
   - Pooled connection string -> set as `DATABASE_URL` in Vercel **Production** (and in a temporary migration shell only when running approved migrations).
   - Direct connection string -> set as `DATABASE_URL_UNPOOLED` for running `npm run db:migrate`.
3. Set strong generated secrets in Vercel Production (`SESSION_SECRET`, `ADMIN_ACCESS_KEY`, `INTERNAL_API_SECRET`) — never reuse local development fallback secrets.
4. Do **not** run `db:migrate` or `db:seed` against the new production database until explicitly approved for the cutover phase.
