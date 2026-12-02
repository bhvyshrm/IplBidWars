# IPL Bid Wars — Production Launch & Operations Runbook

## 1. Architecture & Environments
- **Web App / API**: Next.js 15 App Router deployed on **Vercel** (`vercel.json`: `"framework": "nextjs"`).
- **Database**: **Neon PostgreSQL** managed via Drizzle ORM (`src/db/schema.ts`, migrations under `drizzle/0000`–`0009`).
- **Realtime Multiplayer**: Persistent Node.js **Socket.IO** server (`server/index.ts`) communicating with Vercel API routes via authenticated `/internal/emit` (`INTERNAL_API_SECRET`) and PostgreSQL as source of truth.
- **Play Against Computer**: Runs statelessly through Next.js routes (`/api/single-player/*`) + Neon PostgreSQL (`FOR UPDATE` row locks, no Socket.IO dependency).

### Required Production Environment Variables
Keep **Development**, **Preview**, and **Production** scopes separate cleanly:
1. `DATABASE_URL` — Production Neon pooled connection string (`?sslmode=require`, server-only).
2. `SESSION_SECRET` — Random secret >= 32 characters (used for guest socket tokens & admin cookies; throws `503` in production if unset).
3. `ADMIN_ACCESS_KEY` — Strong admin key >= 16 characters protecting `/admin/players`, `/admin/ops`, `/api/players` mutations, and `/api/admin/ops`.
4. `INTERNAL_API_SECRET` — Shared secret authenticating Next.js API -> Socket.IO `/internal/emit`.
5. `NEXT_PUBLIC_SOCKET_URL` — Public HTTPS URL of the Socket.IO server (e.g., `https://socket.example.com`).
6. `SOCKET_SERVER_INTERNAL_URL` — Internal/HTTPS base URL of the Socket.IO server reachable from Vercel functions.
7. `CORS_ORIGIN` — Comma-separated allowed production frontend origins (exact origin, never `*` with credentials).

---

## 2. Database Backup, Migration & Recovery Strategy
- **Neon Backup Capabilities**:
  - Enable Neon **Point-in-Time Recovery (PITR) / history retention** on your production Neon plan (verify retention window in Neon Console -> Settings -> Storage & History).
  - Before applying schema migrations, create a **Neon Branch snapshot** from `main` to allow instant verification and non-destructive rollback testing.
- **Safe Migration Workflow**:
  1. Generate migrations locally via `npm run db:generate`.
  2. Test against a clean PGlite/non-prod branch (`npm test`).
  3. Run `npm run db:migrate` against staging/branch first, then production.
  4. Never execute destructive `DROP TABLE`, `TRUNCATE`, or `DELETE` against production `auction_sessions` / `auction_bids` / `auction_players`; always use additive **forward-fix** migrations.
- **Recovery Drill Procedure**:
  1. In Neon Console, create a restore branch from timestamp `T - margin` (or last known clean snapshot).
  2. Point staging `DATABASE_URL` at the restored branch and run `GET /api/health` + `npx tsx` read check on recent `auction_sessions`.
  3. Never verify backups only on paper — run this non-destructive branch restore drill monthly and before major schema migrations.

---

## 3. Health, Monitoring & Telemetry
- **Uptime Endpoint**: `GET /api/health` checks PostgreSQL connectivity (`SELECT 1`), latency (`dbLatencyMs`), and catalog availability (`playersCount`), returning `200` (`healthy`) or `503` (`degraded`) without exposing credentials or stack traces.
- **Socket Server Health**: `GET /health` on `server/index.ts` returns `{ ok: true, service: 'ipl-bid-wars-socket' }`.
- **Privacy-Conscious Telemetry (`gameplay_events`)**: Tracks `room_created`, `auction_started`, `ai_decision_error`, `application_error`, plus live aggregate counts of rooms, active/completed auctions, sold/unsold outcomes, and feedback. Zero secrets, tokens, emails, or client IPs are stored in `gameplay_events`.
- **Protected Admin Ops Console (`/admin/ops`)**: Protected by `ADMIN_ACCESS_KEY` (`HttpOnly` cookie session via `POST /api/admin/session`). Displays DB health, live/completed session counts, error counters, recent error logs, and read-only user feedback triage (`new` / `reviewed` / `resolved`). No destructive controls exist that mutate live auctions.

---

## 4. Incident Response Playbook
For any critical production incident:
1. **Identify Affected Component**: Check Vercel logs, Socket.IO logs, `GET /api/health`, and `/admin/ops` error counters.
2. **Assess Blast Radius**: Determine whether multiplayer WebSockets, single-player API ticks, or Neon DB connectivity are impacted.
3. **Preserve Logs & State**: Capture timestamps, `roomId`, and `auctionSessionId` from structured `[ops]` / `[ai-auction]` logs before restarting anything.
4. **Stop Further Corruption**: Do **not** manually edit active purses or completed `sold` results in PostgreSQL. If a bad deployment caused errors, use **Vercel Instant Rollback** to the last verified deployment first.
5. **Diagnose & Reproduce Safely**: Reproduce in a local Vitest/PGlite or Neon branch environment.
6. **Fix & Verify**: Implement fix + add a regression test (`npm test`, `npm run lint`, `npm run build`).
7. **Controlled Release**: Merge through development -> preview -> `main` -> Vercel production deployment.
8. **Verify Recovery**: Re-check `GET /api/health`, create a smoke test room & solo session, and confirm `0` new errors in `/admin/ops`.
9. **Post-Incident Record**: Log root cause, impact duration, and prevention step.

---

## 5. Controlled Release & Update Workflow
1. Branch cleanly from `main` (`git checkout -b fix/...` or `feat/...`).
2. Make focused changes and add/update tests.
3. Run `npx tsc --noEmit && npm run lint && npm test && npm run build`.
4. Verify Drizzle migrations (`npm run db:generate` -> verify SQL has zero unintended drops).
5. Validate Vercel **Preview** deployment + Neon branch migrations before merging.
6. Avoid deploying schema-changing releases during peak active live auctions.
7. Merge to `main`, trigger existing Vercel deployment, and verify `/api/health` + smoke flows.

---

## 6. Legal, Branding & Licensing Checklist Before Commercial Public Scale
- IPL Bid Wars is an **independent, unofficial cricket auction simulation** with original cartoon player/stadium artwork (`CartoonPlayerArt`, `StadiumIllustration`) and fictional AI franchise strategy profiles.
- Not affiliated with, sponsored by, or endorsed by BCCI, IPL, or any official league or franchise.
- Before commercial monetization or paid promotion, obtain legal review for real-world player names, team names/abbreviations, colours, and any external licensed cricket statistics imported into `players.stats`.

---

## 7. Post-Launch Metrics & Evaluated Future Backlog
Track weekly in `/admin/ops`:
- Auction completion ratio (`completed / total`), solo vs multiplayer split, user feedback categories, AI fallback error rate (`ai_decision_error`), and API `500` counts (`application_error`).

**Candidate Backlog (Evaluated — Not Scheduled for Auto-Implementation):**
1. **Shareable Final Squad Summary Image Card** (High user value, low risk, pure client/SSR canvas/SVG export).
2. **Verified Career Cricket Statistics Integration** (High value; requires licensed sports data feed & cache TTLs).
3. **Tournament / Multi-Season Rematch League** (Medium/High complexity; schema extension on `auction_sessions`).
4. **Expanded AI Counter-Bidding & Meta Adaptation** (Medium complexity; configurable weights without rewriting engine).
