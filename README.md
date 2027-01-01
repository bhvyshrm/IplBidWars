# IPL Bid Wars

IPL auction simulation and multiplayer bidding game built with Next.js, a persistent Socket.IO server, Neon PostgreSQL, and Neon Object Storage.

## Architecture

- **Web App (`src/app/`)**: Next.js 15 App Router frontend and REST API routes (single-player and multiplayer auctions, squad/results views, and admin tools).
- **Realtime Server (`server/index.ts`)**: Persistent Socket.IO server managing authoritative auction timers, live bidding, presence, host-disconnect grace transfers, and `/internal/emit` broadcasts from Next.js API routes.
- **Database**: Neon PostgreSQL (Drizzle ORM) — pooled `DATABASE_URL` for runtime queries, unpooled `DATABASE_URL_UNPOOLED` for migrations.
- **Object Storage**: Neon S3-compatible Object Storage for player portraits and uploaded assets.

## Local Development

1. Copy `.env.example` to `.env.local` and configure your Neon credentials and local secrets (set `TRUST_PROXY_HOPS=0` for direct local requests if desired).
2. Run both processes in separate terminals:
   ```bash
   npm run dev
   npm run socket:dev
   ```
3. Next.js runs at `http://localhost:3000` and the Socket.IO server listens on `http://localhost:4000` (`GET /health`).

## Production Deployment & Release Checklist

### Required Environment Variables

Configure these server-side (and one public) variables from `.env.example`:

- **Database**: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`
- **Object Storage**: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3`, `AWS_REGION`
- **Auth & Security**: `SESSION_SECRET` (32+ random chars), `INTERNAL_API_SECRET` (shared between Next.js and Socket.IO), `ADMIN_ACCESS_KEY`, `TRUST_PROXY_HOPS` (`1` behind Vercel/Render/Nginx; `0` direct)
- **Realtime Connectivity**: `NEXT_PUBLIC_SOCKET_URL` (public HTTPS/WSS URL for browsers), `SOCKET_SERVER_INTERNAL_URL` (Next.js -> Socket.IO `/internal/emit` base URL), `CORS_ORIGIN` (comma-separated allowed web origins), `SOCKET_PORT` (defaults to `PORT` or `4000`)

### Single-Node Socket.IO Constraint

Deploy `server/index.ts` (`npm run socket:start`) as a **single persistent instance**. On startup, `bootstrapActiveRoomsFromDatabase()` automatically recovers active and paused rooms (and resolves expired lots) from PostgreSQL so restarts are safe. Horizontal multi-replica scaling is **not** enabled out of the box and would require adding a Socket.IO Redis adapter (and shared rate-limit store).

### Database Migrations & Production Verification

```bash
# Apply migrations safely against the target Neon database
npm run db:migrate:safe

# Verify Drizzle schema, migration sync, and database readiness
npm run verify:prod
```

### Testing & Pre-Deploy Verification

```bash
# Run unit & integration test suite (Vitest + PGlite)
npm test

# Run full Playwright browser E2E suite (starts Socket.IO + Next.js production server)
npm run test:e2e

# Full pre-deploy release gate (Next/server typechecks, zero-warning lint, Vitest, production build)
npm run verify:release
```
