# IPL Bid Wars — Database Backup, Migration & Recovery Guide

## 1. Core Principles

- **Application Rollbacks Do Not Roll Back Database Migrations:** Reverting a Vercel deployment restores previous Next.js code, **not** previous PostgreSQL tables, columns, enums, or data. Schema changes must be backward-compatible (additive) or restored explicitly at the database layer.
- **No Destructive Commands in Production:** Never run `DROP TABLE`, `TRUNCATE`, `DELETE` without scoped predicates, or `drizzle-kit push` against production.
- **Keep the Existing Database Protected:** Treat the verified baseline Neon database (`12` tables, `4` enums, `300` players, `10` migrations) as a protected reference until any replacement database is fully verified.

---

## 2. Neon Branching & Point-in-Time Recovery (PITR)

### 2.1 Snapshot Branch Before Any Risky Change
Neon branches are copy-on-write clones created in seconds without duplicating storage:

```bash
# Create a pre-change backup branch from the current production/main branch
neon branches create --name pre-migration-YYYYMMDD-HHMM --parent main
```

If a migration or import behaves unexpectedly, the pre-change branch preserves the exact state before the operation.

### 2.2 Point-in-Time Recovery (Instant Restore)
- Confirm your Neon plan's **History Retention** window in **Neon Console -> Project Settings -> Storage & History**.
- To recover to timestamp `T` (before an incident):
  1. In Neon Console (or CLI), create a restore branch from timestamp `T`:
     ```bash
     neon branches create --name restore-YYYYMMDD --parent main --timestamp "<ISO-8601-UTC>"
     ```
  2. Inspect the restored branch with `npm run db:check` (pointing a local/staging shell to the restore branch).
  3. Verify row counts in `players` (300), `rooms`, `auction_sessions`, and `auction_bids` before promoting or exporting data.

---

## 3. Safe Logical Exports (`pg_dump`)

Always export using the **direct unpooled** endpoint (`DATABASE_URL_UNPOOLED`, never `-pooler`) so `pg_dump` runs in a consistent snapshot without PgBouncer interference.

### Full Backup (Custom Format — Recommended)
```bash
# Ensure DATABASE_URL_UNPOOLED is loaded in your shell (never print or commit it)
pg_dump "$DATABASE_URL_UNPOOLED" \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="backup_ipl_bid_wars_$(date +%Y%m%d_%H%M%S).dump"
```

### Schema-Only Export
```bash
pg_dump "$DATABASE_URL_UNPOOLED" \
  --schema-only \
  --no-owner \
  --no-privileges \
  --file="schema_ipl_bid_wars_$(date +%Y%m%d).sql"
```

### Player Catalog Export (Data Only)
```bash
pg_dump "$DATABASE_URL_UNPOOLED" \
  --data-only \
  --table=public.players \
  --no-owner \
  --no-privileges \
  --file="players_catalog_$(date +%Y%m%d).sql"
```

> [!WARNING]
> Store `.dump` and `.sql` backup files **outside** the git repository (never inside tracked folders or artifacts) so player/session backups are never accidentally committed.

---

## 4. Restoring From Backups

### Option A: Neon Branch Restore (Preferred — Fastest, Zero Data Loss)
1. Create a branch from the clean timestamp or pre-migration snapshot branch.
2. Verify schema & data integrity with `npm run db:check`.
3. Update target environment variables (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`) or use Neon branch restore/reset only after verifying the snapshot.

### Option B: `pg_restore` into a Clean Database / New Branch
1. Create a fresh empty Neon branch or database.
2. Restore the custom-format dump using `DATABASE_URL_UNPOOLED`:
   ```bash
   pg_restore \
     --dbname="$TARGET_DATABASE_URL_UNPOOLED" \
     --no-owner \
     --no-privileges \
     --clean --if-exists \
     backup_ipl_bid_wars_YYYYMMDD_HHMMSS.dump
   ```
3. Run `npm run db:check` against the restored target to confirm `READY` status (`12` tables, `4` enums, `10` migrations, `300` players).

---

## 5. Migration Failure & Recovery Procedures

### Scenario 1: Migration Fails Before Committing (Transaction Rolled Back)
Drizzle runs each migration SQL file inside a transaction (unless non-transactional DDL like `ALTER TYPE ... ADD VALUE` fails mid-statement).
1. Inspect the error message and check `drizzle.__drizzle_migrations` (`npm run db:check`).
2. Do **not** delete rows from `drizzle.__drizzle_migrations` blindly.
3. Fix the migration issue on a test branch first, verify with `npx drizzle-kit check` and `npm test`, then re-run `npm run db:migrate`.

### Scenario 2: Migration Partially Applied (e.g., Enum Alteration or Interrupted Run)
1. Check `drizzle.__drizzle_migrations` and `information_schema` (`npm run db:check` reports exact missing tables/columns/enums/constraints).
2. If zero user traffic occurred since the pre-migration Neon branch was taken, switch/restore from the pre-migration branch.
3. If live writes already occurred, author an **additive, idempotent forward-fix migration** (e.g., `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`) rather than resetting migration history.

### Scenario 3: Application Code Rolled Back After a Schema Migration
- **Limitation:** Rolling back Vercel to an older commit does **not** undo `ALTER TABLE` / `CREATE TABLE` in Neon.
- **Safe Design Rule:** Always keep migrations **expand-and-contract**:
  1. Release 1: Add nullable columns or new tables (old and new app versions both work).
  2. Release 2: Backfill data and deploy code relying on new columns.
  3. Release 3 (later, only after rollback window expires): Remove deprecated columns if ever needed.

---

## 6. Before-Production-Change Checklist

- [ ] Verify `.env.local` is NOT pointing to production, or explicitly confirm target `DATABASE_URL_UNPOOLED` belongs to the intended target.
- [ ] Run `npx tsc --noEmit`, `npm run lint`, `npx drizzle-kit check`, and `npm test` locally.
- [ ] Create a Neon snapshot branch from `main`/`production` before applying any migration.
- [ ] Review generated SQL in `drizzle/XXXX_*.sql` line by line — confirm **no unintended `DROP`, `TRUNCATE`, or destructive `ALTER`**.
- [ ] Test the migration + `npm run db:check` on a non-production Neon branch first.
- [ ] Confirm no active peak auction traffic is impacted; schedule schema changes during low-traffic windows.
- [ ] After migration, run `npm run db:check` and `GET /api/health?refresh=true` and verify status `200` (`READY`).
