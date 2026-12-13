# IPL Bid Wars — Phase 1 Database Foundation Audit

**Audit Date:** December 13, 2026  
**Repository:** `bhvyshrm/IplBidWars`  
**Stack:** Next.js 15 (App Router) + TypeScript + Neon PostgreSQL + Drizzle ORM + Socket.IO + Vercel

---

## 1. Executive Summary

The repository already has a cohesive, single-layer PostgreSQL architecture powered by **Drizzle ORM** (`drizzle-orm@^0.45.4`, `drizzle-kit@^0.31.11`) and the **Neon serverless driver** (`@neondatabase/serverless@^1.2.1`). A single connection module (`src/db/index.ts`) serves all Next.js API routes, server services, and the standalone Socket.IO server (`server/`), while automated integration tests inject an isolated in-memory **PGlite** (`@electric-sql/pglite@^0.6.0`) instance via `setTestDatabase()`.

Inspection of the live configured Neon database (read-only) confirmed the verified baseline:
- **PostgreSQL Version:** PostgreSQL 18.7 (Neon)
- **Database / Schema / Owner:** `neondb` / `public` / `neondb_owner`
- **Tables:** 12 tables in `public`
- **PostgreSQL Enums:** 4 enums in `public`
- **Migrations:** 10 SQL migration files (`0000`–`0009`) in `drizzle/`, 10 applied rows in `drizzle.__drizzle_migrations`
- **Player Catalog:** 300 unique players (300 available across Sets `A`–`P`, 0 in Set `O`)

**Primary Risk Identified:** `.env.local` currently contains `NEON_BRANCH=production` and shares the same Neon endpoint hostname, branch ID, and database name as `.env.vercel.production`. Without environment separation, local CLI commands (`db:migrate`, `db:push`, `db:seed`) or manual local runs execute directly against the production database.

---

## 2. Current Database Architecture

### 2.1 Connection & Driver Implementation (`src/db/index.ts`)
- **Single Connection Factory:** `getDb()` returns a cached `NeonDatabase<typeof schema>` instance stored on `globalThis` (`__iplBidWarsDb`, `__iplBidWarsPool`, `__iplBidWarsPoolUrl`).
- **Transport Configuration:**
  - `neonConfig.poolQueryViaFetch = true` routes single non-transactional queries over HTTP fetch, reducing serverless cold-start WebSocket overhead.
  - Interactive transactions (`db.transaction(...)` with `FOR UPDATE` row locking) use WebSockets via global `WebSocket` or a `ws` fallback via `createRequire(import.meta.url)`.
- **Pool Tuning:** `max: 5`, `idleTimeoutMillis: 5_000`, `connectionTimeoutMillis: 10_000`, `allowExitOnIdle: true`. Pool errors log `err.message` (no connection strings) and reset the cached singleton so subsequent requests reconnect cleanly.
- **Test Isolation Hook:** `setTestDatabase(db)` allows Vitest integration suites (`tests/helpers/test-db.ts`) to substitute an ephemeral PGlite Drizzle instance without touching Neon.
- **No Duplicate Connections:** Verified across `src/` and `server/`. All services import `getDb` from `@/db`. `server/create-socket-server.ts` delegates all persistence to `src/lib/services/*`.

### 2.2 Drizzle ORM Configuration (`drizzle.config.ts`)
- **Schema Source:** `./src/db/schema.ts`
- **Migrations Directory:** `./drizzle`
- **Dialect:** `postgresql`
- **Flags:** `verbose: true`, `strict: true`
- **Env Loading:** Loads `.env.local` and `.env` via `process.loadEnvFile` if present.
- **Credential Resolution:** `process.env.DATABASE_URL_UNPOOLED?.trim() || process.env.DATABASE_URL?.trim() || 'postgresql://postgres:postgres@localhost:5432/ipl_bid_wars'`.

### 2.3 Neon Project Configuration (`neon.ts`, `src/lib/neon-env.ts`)
- `neon.ts` uses `@neon/config/v1` (`defineConfig`) with `auth: false`, private object storage bucket `uploads`, and a branch TTL policy (`7d` for new non-default branches; no overrides on the default branch).
- `src/lib/neon-env.ts` validates environment variables via `@neon/env` (`parseEnv`):
  - `getNeonPostgresUrl()` → `DATABASE_URL`
  - `getNeonPostgresUnpooledUrl()` → `DATABASE_URL_UNPOOLED`
  - `getNeonStorageConfig()` / `isNeonStorageConfigured()` → `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`
  - `getNeonBranchMetadata()` → `NEON_BRANCH`, `NEON_BRANCH_ID`

### 2.4 Existing Database Schema (`src/db/schema.ts`)

#### PostgreSQL Enums (4)
1. `room_status`: `'waiting'`, `'starting'`, `'completed'`
2. `player_role`: `'Batter'`, `'Bowler'`, `'All-rounder'`, `'Wicketkeeper'`, `'Spinner'`
3. `auction_session_status`: `'initializing'`, `'active'`, `'paused'`, `'set_completed'`, `'completed'`
4. `auction_player_status`: `'upcoming'`, `'active'`, `'sold'`, `'unsold'`

#### Tables (12)
| Table | Purpose | Key Constraints / Notes |
|---|---|---|
| `rooms` | Auction room configuration & lobby state | Unique `code`, status index, 8 `CHECK` constraints (`max_participants`, `virtual_purse`, `virtual_purse_inr`, squad bounds, timer, `game_mode`, `ai_difficulty`, `ai_opponent_count`) |
| `participants` | Human & AI participants inside a room | FK `room_id -> rooms.id` (`CASCADE`), unique `(room_id, selected_franchise)` and `(room_id, normalized_display_name)`, `session_token_hash` |
| `players` | Master cricket player catalog (300 players) | Unique `normalized_name` & `player_code`, indexes on `set_code`, `player_tier`, `capped_status`, `primary_role`, `nationality`, `is_available`, `base_price`; JSONB `stats` & `avatar_config` |
| `auction_sessions` | Live/completed auction state per room | 1:1 unique FK `room_id -> rooms.id` (`CASCADE`), `state_version` optimistic concurrency, AI schedule fields, timer & bid snapshot |
| `auction_players` | Per-session player queue & outcome | FK `auction_session_id` (`CASCADE`), FK `player_id` (`RESTRICT`), unique `(auction_session_id, player_id)` & `(auction_session_id, sequence_number)`, selling price `CHECK` |
| `auction_franchise_states` | Per-session franchise purse & squad slots | FK `auction_session_id` & `participant_id` (`CASCADE`), unique `(session_id, franchise_id)` & `(session_id, participant_id)`, strict INR accounting `CHECK` (`remaining_purse_inr + spent_inr = initial_purse_inr`) |
| `auction_bids` | Immutable lot-by-lot bid ledger | FK `auction_session_id`, `auction_player_id`, `participant_id` (`CASCADE`), `player_id` (`RESTRICT`), unique `(auction_player_id, sequence_in_lot)` |
| `unsold_players_log` | Dynamic Set `O` unsold player register per session | FK `auction_session_id` (`CASCADE`), `player_id` (`RESTRICT`), unique `(auction_session_id, player_id)` |
| `auction_set_orders` | Server-shuffled per-set lot ordering (`A`–`P`, `O`) | FK `auction_session_id` (`CASCADE`), unique `(auction_session_id, set_code)`, `randomized_player_ids` JSONB |
| `auction_activity_log` | Per-session human-readable & AI decision feed | FK `auction_session_id` (`CASCADE`), optional FKs to `players` / `participants` (`SET NULL`), JSONB `metadata` for AI insights |
| `gameplay_events` | Operational & error telemetry (PII-free) | Optional FKs to `rooms` / `auction_sessions` (`SET NULL`), indexed by `(event_type, created_at)` and `(severity, created_at)` |
| `user_feedback` | Player-submitted bug/suggestion reports | Indexed by `(status, created_at)` |

### 2.5 Migration History (`drizzle/`)
All 10 migrations are tracked in `drizzle/meta/_journal.json` with matching snapshots (`0000`–`0009`) and verified clean by `npx drizzle-kit check`:
- `0000_init_rooms_participants.sql` — `room_status` enum, `rooms`, `participants`
- `0001_mean_la_nuit.sql` — `auction_player_status`, `auction_session_status`, `player_role` enums; `players`, `auction_sessions`, `auction_players`, `auction_franchise_states`, `unsold_players_log`
- `0002_lame_polaris.sql` — Added `'Spinner'` to `player_role`, created `auction_bids`
- `0003_lovely_boomerang.sql` — Added `'set_completed'` to `auction_session_status`, created `auction_set_orders`
- `0004_organic_masque.sql` — Upgraded INR columns to `bigint`, default purse `100`, added `initial_purse_inr`, `remaining_purse_inr`, `spent_inr` on `auction_franchise_states`
- `0005_nebulous_king_cobra.sql` — Added `rules_version` to `auction_sessions`
- `0006_mature_greymalkin.sql` — Added single-player AI fields (`is_ai`, `ai_identifier`, `ai_difficulty`, `participant_status`) and `auction_sessions.game_mode`
- `0007_same_toad.sql` — Created `auction_activity_log`
- `0008_same_vindicator.sql` — Added `metadata` JSONB to `auction_activity_log`
- `0009_fair_carmella_unuscione.sql` — Created `gameplay_events` and `user_feedback`

### 2.6 Seed Implementation (`src/db/seed-players.ts`)
- Reads `src/db/seeds/players.seed.json` (generated by `src/db/seeds/build-official-catalog.ts`).
- Validates every player with `createPlayerSchema` (Zod) and checks uniqueness of `normalizedName` and `playerCode`.
- Idempotently matches existing `players` rows by `player_code` or `normalized_name`, preserving existing UUIDs and foreign-key integrity in `auction_players` / `auction_bids`.
- Validates the 300-player distribution across Sets `A`–`P` (`0` in Set `O`) and base prices (`₹2 Cr`, `₹1 Cr`, `₹50 L`).

### 2.7 Environment Variable Requirements
| Variable | Scope | Purpose |
|---|---|---|
| `DATABASE_URL` | Server | Neon pooled (`-pooler`) PostgreSQL connection string (`?sslmode=require`) |
| `DATABASE_URL_UNPOOLED` | CLI / Migrations | Neon direct PostgreSQL connection string (no `-pooler`) for Drizzle Kit & `pg_dump` |
| `NEON_BRANCH` / `NEON_BRANCH_ID` | Server / Ops | Optional Neon branch metadata injected by Neon/Vercel integration |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | Server | Optional Neon Object Storage S3 credentials |
| `SESSION_SECRET` | Server / Socket | Signs guest socket tickets & admin session cookies (required in production) |
| `ADMIN_ACCESS_KEY` | Server | Protects `/admin/players`, `/admin/ops`, `/api/players` mutations, `/api/admin/ops` |
| `INTERNAL_API_SECRET` | Server / Socket | Authenticates Next.js API -> Socket.IO `/internal/emit` |
| `NEXT_PUBLIC_SOCKET_URL`, `SOCKET_SERVER_INTERNAL_URL`, `SOCKET_PORT`, `CORS_ORIGIN` | Web / Socket | Multiplayer Socket.IO endpoints & CORS |

### 2.8 API Routes Depending on PostgreSQL
- **Health & Operations:** `/api/health`, `/api/feedback`, `/api/admin/ops` (and `/api/admin/session` for admin cookie auth)
- **Catalog & Sets:** `/api/players`, `/api/players/[id]`, `/api/sets`, `/api/sets/[setCode]`
- **Multiplayer Rooms & Auction:** `/api/rooms`, `/api/rooms/join`, `/api/rooms/[code]`, `/api/rooms/[code]/franchise`, `/api/rooms/[code]/ready`, `/api/rooms/[code]/rules-ack`, `/api/rooms/[code]/settings`, `/api/rooms/[code]/leave`, `/api/rooms/[code]/participants/[participantId]`, `/api/rooms/[code]/start`, `/api/rooms/[code]/socket-token`, `/api/rooms/[code]/auction`, `/api/rooms/[code]/auction/enter-set`
- **Single-Player Mode:** `/api/single-player/sessions`, `/api/single-player/[code]`, `/api/single-player/[code]/bid`, `/api/single-player/[code]/pass`, `/api/single-player/[code]/next`, `/api/single-player/[code]/resolve`, `/api/single-player/[code]/pause`, `/api/single-player/[code]/enter-set`, `/api/single-player/[code]/reauction`, `/api/single-player/[code]/ai-tick`
- **Object Storage (S3, non-Postgres):** `/api/storage/objects`, `/api/storage/upload`

### 2.9 Existing Database Health Checks
- `GET /api/health` (`src/app/api/health/route.ts`) delegates to `getSystemHealthSummary()` -> `validateDatabaseReadiness()`.
- Checks live `SELECT 1` latency, presence of all 12 tables, columns, 4 enums, foreign keys, indexes, check constraints, `drizzle.__drizzle_migrations` count vs `drizzle/meta/_journal.json`, and 300-player set completeness.
- Uses short TTL caching (`30s` when healthy, `5s` when degraded) unless `?refresh=true` is passed.

---

## 3. Identified Risks, Gaps & Findings

| Category | Finding | Severity | Status / Recommendation |
|---|---|---|---|
| **Environment Separation** | `.env.local` has `NEON_BRANCH=production` and points to the exact same Neon host, branch ID, and database as `.env.vercel.production`. | **CRITICAL** | Point `.env.local` to a dedicated Neon `dev` branch (or new project/branch) after Phase 1. Add runtime/CLI warnings and production seed guards. |
| **Hardcoded Fallback Credentials** | `drizzle.config.ts` contained a fallback `'postgresql://postgres:postgres@localhost:5432/ipl_bid_wars'` when env vars are unset, and silently fell back to pooled `DATABASE_URL` without warning. | **Medium** | Removed hardcoded credentials fallback in `drizzle.config.ts` (use non-credential placeholder only for offline schema checks) and emit explicit warning if running Drizzle Kit against a `-pooler` URL. |
| **Missing Env Validation** | `src/lib/neon-env.ts` checked variable presence via `@neon/env` but did not validate pooled vs unpooled endpoint alignment, URL syntax, or dev/prod branch mismatch. | **Medium** | Add `validateDatabaseEnvironment()` in `src/lib/neon-env.ts` (non-secret inspection of endpoint mode, SSL, DB name consistency, and branch separation). |
| **Incomplete CLI Diagnostics** | `npm run db:check` (`src/db/check-readiness.ts`) did not report `current_database()`, `current_user`, `current_schema()`, server `version()`, env validation, pooled vs direct detection, or the 5 standard diagnostic statuses (`READY`, `CONFIGURATION_ERROR`, `CONNECTION_ERROR`, `SCHEMA_NOT_READY`, `MIGRATION_PENDING`). | **Medium** | Upgrade `src/db/check-readiness.ts` with a structured, secret-free diagnostic report covering all 8 checks and 5 statuses. |
| **Missing Seed Production Safeguard** | `npm run db:seed` could execute writes against `NEON_BRANCH=production` without confirmation. | **Medium** | Add CLI guard requiring `ALLOW_PRODUCTION_SEED=true` (or `--allow-production`) when `NEON_BRANCH === 'production'`. |
| **Health Endpoint Gaps** | `GET /api/health` omitted explicit `migrationReady`, `appliedMigrationsCount`, `expectedMigrationsCount`, and safe `databaseIdentity` (`databaseName`, `schemaName`, `endpointMode`). | **Low** | Enrich `getSystemHealthSummary()` & `validateDatabaseReadiness()` additively while preserving 100% of existing response fields and excluding `current_user`, `version()`, hosts, and secrets. |
| **Unsafe DB Operations** | `tx.delete` exists only in scoped room/participant cleanup (`room-service.ts`) and Set `O` reauction (`auction-service.ts` deleting a single `unsold_players_log` row on sale). `TRUNCATE` appears only in `tests/operations-launch.integration.test.ts` (PGlite). No `sql.raw` usage exists. | **Low (Verified Safe)** | Keep `db:push` documented as local/ephemeral-branch only; never use `db:push` on production. |
| **Neon Branch Assumptions** | No application code hardcodes `'production'` or `'main'` branch names (`neon.ts` uses `branch.isDefault`, `neon-env.ts` treats `NEON_BRANCH` as optional metadata). Only `.env.local` pins `production`. | **Low** | Keep branch-agnostic code; fix `.env.local` separation manually. |
| **Dev Auth Fallbacks** | `admin-auth.ts` and `guest-session.ts` fall back to fixed dev secrets when `NODE_ENV !== 'production'`, and fail closed (`503`) in production. | **Info** | Acceptable for local dev; ensure Vercel Production always sets strong `SESSION_SECRET` and `ADMIN_ACCESS_KEY`. |
| **Duplicate DB Connections** | None found (`src/db/index.ts` is the sole Drizzle/Pool module). | **None** | Preserve single `getDb()` pattern. |

---

## 4. Recommendations

1. **Immediate (Before Phase 2):** Create or switch `.env.local` to a dedicated Neon development branch (`neon branches create --name dev`) so local development never writes to production.
2. **Database Safety:** Keep Drizzle SQL migrations (`drizzle/0000`–`0009`) strictly append-only; never run `db:push` or `TRUNCATE`/`DROP` against production.
3. **Observability:** Use the upgraded `npm run db:check` before and after any branch switch or migration, and monitor `GET /api/health` after deployments.
4. **Target Architecture Readiness:** Maintain the existing 12 tables and incrementally introduce missing normalized domain tables (e.g., `franchises`, `auction_sets`, `player_statistics`, `franchise_squads`, `ai_decisions`) only through additive migrations in future phases when needed.
