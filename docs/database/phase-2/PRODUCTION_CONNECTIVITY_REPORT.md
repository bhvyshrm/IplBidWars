# IPL Bid Wars — Stage 1 Production Database Connectivity Diagnostic Report

**Inspection Date:** December 13, 2026  
**Production URL:** `https://iplbidwars.vercel.app`  
**Target Neon Project:** `misty-truth-38538222` (Branch: `production`, ID: `br-noisy-salad-bep0psy1`, DB: `neondb`, Role: `neondb_owner`)

---

## 1. Stage 1 Status: `BLOCKED (Manual Vercel Dashboard Update Required)`

The Neon database `misty-truth-38538222` (`production` branch, pooled host `ep-tiny-haze-beh6r0v7-pooler.c-9.us-east-2.aws.neon.tech`, direct host `ep-tiny-haze-beh6r0v7.c-9.us-east-2.aws.neon.tech`) is **online, reachable, migrated (`10/10`), and seeded (`300` players)**.

However, the deployed application at `https://iplbidwars.vercel.app` is **not** connecting to that healthy database due to Vercel Production environment variable misconfiguration, which requires manual updates in the **Vercel Dashboard**.

---

## 2. Observed Live Production Evidence

### 2.1 Live Endpoint Probes (December 13, 2026)

1. **`GET https://iplbidwars.vercel.app/api/health?refresh=true`** -> **HTTP `503`**
   - `readinessCode`: `"DB_CONNECTION_FAILED"`
   - `diagnosticCategory`: `"DB_CONNECTION_FAILED"`
   - `database`: `"unreachable"`
   - `dbLatencyMs`: **`0.74`** (sub-millisecond failure — no network round-trip to Neon occurred)
   - `neonBranch`: **`null`**
   - `objectStorage`: `{ "configured": false, "bucket": "uploads" }`
   - `message`: `"Database connection unavailable. Unable to reach Neon PostgreSQL; verify connectivity and retry."`

2. **`GET https://iplbidwars.vercel.app/api/players?limit=1`** -> **HTTP `500`**
   - `{"error":"An unexpected server error occurred. Please try again.","code":"INTERNAL_ERROR"}`

3. **`GET https://iplbidwars.vercel.app/api/sets`** -> **HTTP `500`**
   - `{"error":"An unexpected server error occurred. Please try again.","code":"INTERNAL_ERROR"}`

4. **`POST https://iplbidwars.vercel.app/api/single-player/sessions`** -> **HTTP `500`**
   - `{"error":"An unexpected server error occurred. Please try again.","code":"INTERNAL_ERROR"}`

### 2.2 Neon Project & Local Baseline Verification

- `neon branches list --project-id misty-truth-38538222`:
  - Branch `production` (`br-noisy-salad-bep0psy1`) status is **`ready`**.
- `.env.vercel.production` (local pulled env file) points to:
  - `NEON_BRANCH=production` (`br-noisy-salad-bep0psy1`)
  - Pooled host: `ep-tiny-haze-beh6r0v7-pooler.c-9.us-east-2.aws.neon.tech` (`neondb`, `sslmode=require`)
  - Direct host: `ep-tiny-haze-beh6r0v7.c-9.us-east-2.aws.neon.tech` (`neondb`, `sslmode=require`)
  - Object storage (`AWS_*`), `SESSION_SECRET`, `ADMIN_ACCESS_KEY`, `INTERNAL_API_SECRET` all present.
- `npm run db:check` against `ep-tiny-haze-beh6r0v7-pooler.c-9.us-east-2.aws.neon.tech` returned:
  - `diagnosticStatus: "READY"`, `12` tables, `4` enums, `10/10` migrations, `300` players.

---

## 3. Root Cause Analysis

| Failure Mode Tested Locally | `/api/health` Code & Latency | API Route (`/api/players`, `/api/single-player/sessions`) | Matches Live Prod? |
|---|---|---|---|
| Missing / empty `DATABASE_URL` | `DB_NOT_CONFIGURED` (~0.05–1.39 ms) | `503 DB_NOT_CONFIGURED` | No |
| Wrong host / wrong password / unreachable Neon | `DB_CONNECTION_FAILED` (~5.4–2245 ms) | `503 DB_CONNECTION_FAILED` | No |
| **Malformed `DATABASE_URL` (`ERR_INVALID_URL`, e.g., quoted string or `psql '...'` prefix)** | **`DB_CONNECTION_FAILED` (`0.10–1.28 ms`)** | **`500 INTERNAL_ERROR`** | **YES (Exact Match)** |

**Verified Root Causes on `https://iplbidwars.vercel.app`:**
1. **Vercel Production `DATABASE_URL` is misconfigured/malformed:** It fails URI parsing (`ERR_INVALID_URL`) in `< 1 ms` inside `@neondatabase/serverless` before any network call is attempted, causing `/api/health` to report `DB_CONNECTION_FAILED` in `0.74 ms` and causing data routes to fall through to `500 INTERNAL_ERROR` (previously unmapped in `route-helpers.ts`).
2. **Vercel Production Environment Variables Are Out of Sync with Neon Project `misty-truth-38538222`:** Live `/api/health` reports `neonBranch: null` and `objectStorage.configured: false`, whereas `.env.vercel.production` has both `NEON_BRANCH=production` and `AWS_*` configured. This also explains earlier diagnostics showing a different/empty database.

---

## 4. Application-Side Code Fixes Applied (Smallest Safe Changes)

While Vercel Dashboard variables must be updated manually, three small improvements were made so malformed `DATABASE_URL` errors are never misclassified as network outages or opaque `500 INTERNAL_ERROR` responses, and real sanitized causes appear in server logs:
1. [src/lib/neon-env.ts](file:///Users/bhavyasharma/Creations/IplBidWars/src/lib/neon-env.ts): `getNeonPostgresUrl()` and `getNeonPostgresUnpooledUrl()` now validate PostgreSQL URI syntax (`assertValidPostgresUri`) without exposing secrets.
2. [src/lib/services/db-readiness.ts](file:///Users/bhavyasharma/Creations/IplBidWars/src/lib/services/db-readiness.ts): `classifyConnectionError()` classifies `ERR_INVALID_URL` / invalid URI errors as `DB_NOT_CONFIGURED`, detects Neon quota errors (`53000` / `402`), and logs sanitized `code=...` diagnostics (`postgresql://***REDACTED***`).
3. [src/lib/api/route-helpers.ts](file:///Users/bhavyasharma/Creations/IplBidWars/src/lib/api/route-helpers.ts): `classifyInfrastructureError()` maps `ERR_INVALID_URL`, invalid URI errors, `fetch failed`, and SQLSTATE `53000` to `503 DB_NOT_CONFIGURED` / `503 DB_CONNECTION_FAILED` (`skipDbTelemetry: true`) and redacts any connection URI in error logs.

---

## 5. Exact Manual Actions Required in Vercel Dashboard

In **Vercel Dashboard -> Project (`IplBidWars`) -> Settings -> Environment Variables**, check and update the following for the **Production** environment (and **Preview** with a preview Neon branch if used):

| Variable Name | Target Scope | What to Verify |
|---|---|---|
| `DATABASE_URL` | **Production** | Set to the exact Neon **pooled** connection string for project `misty-truth-38538222`, branch `production`, host `ep-tiny-haze-beh6r0v7-pooler.c-9.us-east-2.aws.neon.tech`, database `neondb`, role `neondb_owner`, ending in `?sslmode=require`. **Ensure there are NO surrounding quotes (`"` or `'`), NO leading/trailing spaces, and NO `psql` command prefix.** |
| `DATABASE_URL_UNPOOLED` | **Production** | Set to the exact Neon **direct** connection string (host `ep-tiny-haze-beh6r0v7.c-9.us-east-2.aws.neon.tech`, no `-pooler`, `?sslmode=require`, no quotes). |
| `NEON_BRANCH` | **Production** | `production` |
| `NEON_BRANCH_ID` | **Production** | `br-noisy-salad-bep0psy1` |
| `SESSION_SECRET` | **Production** | Strong random secret (32+ chars; must match Socket.IO server if multiplayer is enabled). |
| `ADMIN_ACCESS_KEY` | **Production** | Strong admin key (16+ chars). |
| `INTERNAL_API_SECRET` | **Production** | Strong shared secret matching Socket.IO server. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION` | **Production** | Set if Neon Object Storage (`uploads` bucket) is enabled for Production. |

After saving the variables in Vercel Dashboard, **redeploy Production** (with existing build cache cleared or a new deployment) and verify:
```bash
curl -sS "https://iplbidwars.vercel.app/api/health?refresh=true"
```
Expected result once Vercel env vars & redeploy are applied:
- `database`: `"connected"`
- `schemaReady`: `true`
- `missingTablesCount`: `0`
- `playersCount`: `300`
- `neonBranch`: `"production"`
