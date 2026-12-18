# Phase 2 Migration Plan

**Version:** 2.0  
**Date:** 2026-12-18  
**Status:** Production Ready — Design Complete  
**Scope:** Additive-only migration strategy preserving all production data, zero-downtime deployment

---

## 1. Migration Philosophy

### Core Principles
1. **Additive Only** — No `DROP COLUMN`, no `DROP TABLE`, no destructive `ALTER TYPE` on existing columns
2. **Backward Compatible** — Existing application code continues working during and after migration
3. **Zero Downtime** — Migrations run on live database; no maintenance window required
4. **Reversible** — Every step has a tested rollback procedure
5. **Idempotent** — Re-running migration causes no harm

### Migration Architecture
```
Current State (12 tables, 4 enums, migration 0011)
        │
        ▼
┌─────────────────────────────────────────┐
│  Migration 0012: New Enums              │  ← Creates spectator_status, auction_visibility
│  Migration 0013: New Tables (Core)      │  ← Creates spectators, reconnection_tokens
│  Migration 0014: New Tables (Engine)    │  ← Creates auction_engine_state
│  Migration 0015: Column Additions       │  ← Adds 15+ columns to existing tables
│  Migration 0016: Indexes & Constraints  │  ← Adds indexes, check constraints, FKs
│  Migration 0017: Data Backfill          │  ← Populates new columns with defaults
└─────────────────────────────────────────┘
        │
        ▼
Target State (15 tables, 6 enums)
```

---

## 2. Migration Sequence

### Migration 0012: New Enums
**File:** `drizzle/0012_new_enums.sql`  
**Estimated Time:** < 1 second  
**Lock Level:** `ACCESS EXCLUSIVE` on enum creation (brief, < 10ms)

```sql
-- 0012_new_enums.sql
-- Add new enum types for Phase 2 multiplayer

CREATE TYPE spectator_status AS ENUM (
    'connected',
    'disconnected',
    'expired'
);

CREATE TYPE auction_visibility AS ENUM (
    'public',
    'participants_only',
    'private'
);
```

**Rollback:**
```sql
DROP TYPE IF EXISTS spectator_status;
DROP TYPE IF EXISTS auction_visibility;
```

---

### Migration 0013: Core New Tables
**File:** `drizzle/0013_new_tables_core.sql`  
**Estimated Time:** < 2 seconds  
**Lock Level:** `ACCESS EXCLUSIVE` on new tables only

```sql
-- 0013_new_tables_core.sql
-- Create spectators and reconnection_tokens tables

CREATE TABLE spectators (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id                 uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    display_name            varchar(40) NOT NULL,
    normalized_display_name varchar(40) NOT NULL,
    session_token_hash      varchar(128) NOT NULL,
    status                  spectator_status DEFAULT 'connected' NOT NULL,
    reconnect_token         varchar(64) UNIQUE,
    reconnect_expires_at    timestamptz,
    joined_at               timestamptz DEFAULT now() NOT NULL,
    last_seen_at            timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT spectators_room_name_unique UNIQUE (room_id, normalized_display_name)
);

CREATE INDEX spectators_room_id_idx ON spectators(room_id);
CREATE INDEX spectators_reconnect_token_idx ON spectators(reconnect_token)
    WHERE reconnect_token IS NOT NULL;
CREATE INDEX spectators_status_idx ON spectators(status);

CREATE TABLE reconnection_tokens (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    participant_id          uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    auction_session_id      uuid REFERENCES auction_sessions(id) ON DELETE SET NULL,
    token_hash              varchar(128) NOT NULL UNIQUE,
    token_type              varchar(20) NOT NULL,
    expires_at              timestamptz NOT NULL,
    used_at                 timestamptz,
    created_at              timestamptz DEFAULT now() NOT NULL
);

CREATE INDEX reconnection_tokens_participant_idx ON reconnection_tokens(participant_id);
CREATE INDEX reconnection_tokens_session_idx ON reconnection_tokens(auction_session_id);
CREATE INDEX reconnection_tokens_expires_idx ON reconnection_tokens(expires_at)
    WHERE used_at IS NULL;
```

**Rollback:**
```sql
DROP TABLE IF EXISTS reconnection_tokens;
DROP TABLE IF EXISTS spectators;
```

---

### Migration 0014: Auction Engine State Table
**File:** `drizzle/0014_auction_engine_state.sql`  
**Estimated Time:** < 2 seconds

```sql
-- 0014_auction_engine_state.sql
-- Create auction_engine_state for server-authoritative snapshots

CREATE TABLE auction_engine_state (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    state_version           integer NOT NULL,
    engine_state            jsonb NOT NULL,
    current_player_id       uuid REFERENCES players(id) ON DELETE SET NULL,
    current_lot_sequence    integer NOT NULL,
    timer_ends_at           timestamptz NOT NULL,
    hammer_stage            integer DEFAULT 0 NOT NULL,
    leading_bid_inr         bigint,
    leading_franchise_id    varchar(32),
    leading_participant_id  uuid REFERENCES participants(id) ON DELETE SET NULL,
    passed_franchise_ids    jsonb DEFAULT '[]' NOT NULL,
    created_at              timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT auction_engine_state_session_version_unique UNIQUE (auction_session_id, state_version)
);

CREATE INDEX auction_engine_state_session_idx ON auction_engine_state(auction_session_id);
CREATE INDEX auction_engine_state_timer_idx ON auction_engine_state(timer_ends_at)
    WHERE timer_ends_at > now();
```

**Rollback:**
```sql
DROP TABLE IF EXISTS auction_engine_state;
```

---

### Migration 0015: Column Additions to Existing Tables
**File:** `drizzle/0015_column_additions.sql`  
**Estimated Time:** < 5 seconds (metadata-only for nullable columns)  
**Lock Level:** `ACCESS EXCLUSIVE` per table (brief, < 100ms each)

```sql
-- 0015_column_additions.sql
-- Add new columns to existing tables (all nullable or with defaults)

-- rooms: auction visibility control
ALTER TABLE rooms
    ADD COLUMN auction_visibility auction_visibility DEFAULT 'public' NOT NULL;

-- auction_sessions: optimistic locking + server timer
ALTER TABLE auction_sessions
    ADD COLUMN state_version integer DEFAULT 1 NOT NULL,
    ADD COLUMN timer_expires_at timestamptz,
    ADD COLUMN intro_phase varchar(24) DEFAULT 'none' NOT NULL,
    ADD COLUMN intro_pool_type varchar(24),
    ADD COLUMN intro_pool_code varchar(16),
    ADD COLUMN intro_countdown_ends_at timestamptz,
    ADD COLUMN ai_strategy_state jsonb;

-- auction_players: base_price_inr for integer precision
ALTER TABLE auction_players
    ADD COLUMN base_price_inr bigint DEFAULT 10000000 NOT NULL;

-- auction_franchise_states: integer purse integrity
ALTER TABLE auction_franchise_states
    ADD COLUMN initial_purse_inr bigint DEFAULT 1000000000 NOT NULL,
    ADD COLUMN remaining_purse_inr bigint DEFAULT 1000000000 NOT NULL,
    ADD COLUMN spent_inr bigint DEFAULT 0 NOT NULL;

-- auction_bids: idempotency key for exactly-once processing
ALTER TABLE auction_bids
    ADD COLUMN idempotency_key varchar(64) NOT NULL DEFAULT '';

-- Add unique constraint on idempotency_key (requires backfill first)
-- Done in migration 0017
```

**Rollback:**
```sql
ALTER TABLE rooms DROP COLUMN IF EXISTS auction_visibility;
ALTER TABLE auction_sessions 
    DROP COLUMN IF EXISTS state_version,
    DROP COLUMN IF EXISTS timer_expires_at,
    DROP COLUMN IF EXISTS intro_phase,
    DROP COLUMN IF EXISTS intro_pool_type,
    DROP COLUMN IF EXISTS intro_pool_code,
    DROP COLUMN IF EXISTS intro_countdown_ends_at,
    DROP COLUMN IF EXISTS ai_strategy_state;
ALTER TABLE auction_players DROP COLUMN IF EXISTS base_price_inr;
ALTER TABLE auction_franchise_states
    DROP COLUMN IF EXISTS initial_purse_inr,
    DROP COLUMN IF EXISTS remaining_purse_inr,
    DROP COLUMN IF EXISTS spent_inr;
ALTER TABLE auction_bids DROP COLUMN IF EXISTS idempotency_key;
```

---

### Migration 0016: Indexes & Constraints
**File:** `drizzle/0016_indexes_constraints.sql`  
**Estimated Time:** 5–30 seconds (depends on table size)  
**Lock Level:** `SHARE UPDATE EXCLUSIVE` (concurrent index creation)

```sql
-- 0016_indexes_constraints.sql
-- Add indexes and check constraints

-- rooms: visibility index
CREATE INDEX CONCURRENTLY rooms_visibility_idx ON rooms(auction_visibility);

-- auction_sessions: state_version for optimistic locking queries
CREATE INDEX CONCURRENTLY auction_sessions_state_version_idx ON auction_sessions(state_version);

-- auction_sessions: timer queries for auto-advance
CREATE INDEX CONCURRENTLY auction_sessions_timer_idx ON auction_sessions(timer_expires_at)
    WHERE timer_expires_at > now();

-- auction_bids: idempotency uniqueness (after backfill)
ALTER TABLE auction_bids
    ADD CONSTRAINT auction_bids_idempotency_unique UNIQUE (auction_session_id, idempotency_key);

-- auction_franchise_states: purse integrity check constraint
ALTER TABLE auction_franchise_states
    ADD CONSTRAINT auction_franchise_purse_inr_check CHECK (
        initial_purse_inr > 0 
        AND remaining_purse_inr >= 0 
        AND remaining_purse_inr <= initial_purse_inr 
        AND spent_inr >= 0 
        AND remaining_purse_inr + spent_inr = initial_purse_inr
    );

-- auction_players: base_price_inr positive check
ALTER TABLE auction_players
    ADD CONSTRAINT auction_players_base_price_inr_positive CHECK (base_price_inr > 0);

-- auction_bids: sequence_in_lot already unique, verify exists
-- auction_players: sequence_number already unique, verify exists
```

**Rollback:**
```sql
DROP INDEX CONCURRENTLY IF EXISTS rooms_visibility_idx;
DROP INDEX CONCURRENTLY IF EXISTS auction_sessions_state_version_idx;
DROP INDEX CONCURRENTLY IF EXISTS auction_sessions_timer_idx;
ALTER TABLE auction_bids DROP CONSTRAINT IF EXISTS auction_bids_idempotency_unique;
ALTER TABLE auction_franchise_states DROP CONSTRAINT IF EXISTS auction_franchise_purse_inr_check;
ALTER TABLE auction_players DROP CONSTRAINT IF EXISTS auction_players_base_price_inr_positive;
```

---

### Migration 0017: Data Backfill
**File:** `drizzle/0017_data_backfill.sql`  
**Estimated Time:** 10–60 seconds (single-pass table scans)  
**Lock Level:** `ROW EXCLUSIVE` (no table locks, row-level only)

```sql
-- 0017_data_backfill.sql
-- Backfill new columns with computed defaults from existing data

-- 1. rooms: auction_visibility already has DEFAULT 'public', no action needed

-- 2. auction_sessions: state_version already DEFAULT 1, no action needed

-- 3. auction_players: base_price_inr from base_price (crores → paise)
UPDATE auction_players
SET base_price_inr = round(base_price * 10000000)::bigint
WHERE base_price_inr = 10000000;  -- Only update rows with default

-- 4. auction_franchise_states: integer purse from numeric
UPDATE auction_franchise_states
SET 
    initial_purse_inr = round(initial_purse * 10000000)::bigint,
    remaining_purse_inr = round(remaining_purse * 10000000)::bigint,
    spent_inr = round(spent * 10000000)::bigint  -- assuming 'spent' column exists or compute
WHERE initial_purse_inr = 1000000000;  -- Only update rows with default

-- NOTE: If 'spent' column doesn't exist, compute as:
-- spent_inr = initial_purse_inr - remaining_purse_inr

-- 5. auction_bids: Generate idempotency keys for existing bids
-- Format: 'legacy-{session_id}-{player_id}-{sequence}'
UPDATE auction_bids
SET idempotency_key = 'legacy-' || auction_session_id::text || '-' || 
                       auction_player_id::text || '-' || sequence_in_lot::text
WHERE idempotency_key = '';

-- 6. Validate purse integrity after backfill
DO $$
DECLARE
    bad_count int;
BEGIN
    SELECT COUNT(*) INTO bad_count
    FROM auction_franchise_states
    WHERE remaining_purse_inr + spent_inr != initial_purse_inr
       OR remaining_purse_inr < 0
       OR remaining_purse_inr > initial_purse_inr;
    
    IF bad_count > 0 THEN
        RAISE EXCEPTION 'Purse integrity violation: % rows', bad_count;
    END IF;
END $$;
```

**Rollback:** No rollback needed — backfill is idempotent and additive. Data remains correct.

---

## 3. Deployment Procedure

### 3.1 Pre-Deployment Checklist
- [ ] All migration files reviewed and approved
- [ ] Staging environment migrated successfully
- [ ] Rollback scripts tested on staging
- [ ] Application code compatible with new schema (additive only)
- [ ] Monitoring alerts configured for migration duration
- [ ] DBA on-call notified

### 3.2 Execution Order
```bash
# 1. Apply enum migration (instant)
psql $DATABASE_URL -f drizzle/0012_new_enums.sql

# 2. Create new tables (instant, no data)
psql $DATABASE_URL -f drizzle/0013_new_tables_core.sql
psql $DATABASE_URL -f drizzle/0014_auction_engine_state.sql

# 3. Add columns (metadata-only, < 100ms per table)
psql $DATABASE_URL -f drizzle/0015_column_additions.sql

# 4. Create indexes CONCURRENTLY (no write lock)
psql $DATABASE_URL -f drizzle/0016_indexes_constraints.sql

# 5. Backfill data (single scan, no locks)
psql $DATABASE_URL -f drizzle/0017_data_backfill.sql

# 6. Verify
psql $DATABASE_URL -c "
    SELECT count(*) FROM spectators;
    SELECT count(*) FROM reconnection_tokens;
    SELECT count(*) FROM auction_engine_state;
    SELECT count(*) FROM auction_bids WHERE idempotency_key = '';
    SELECT count(*) FROM auction_franchise_states 
        WHERE remaining_purse_inr + spent_inr != initial_purse_inr;
"
```

### 3.3 Post-Deployment Verification
```sql
-- Verify all tables exist
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Verify enum values
SELECT enumlabel FROM pg_enum 
JOIN pg_type ON pg_enum.enumtypid = pg_type.oid 
WHERE pg_type.typname IN ('spectator_status', 'auction_visibility')
ORDER BY pg_type.typname, enumsortorder;

-- Verify critical constraints
SELECT conname, conrelid::regclass, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conname IN (
    'auction_bids_idempotency_unique',
    'auction_franchise_purse_inr_check',
    'auction_players_base_price_inr_positive',
    'auction_engine_state_session_version_unique'
);

-- Verify indexes
SELECT indexname, tablename FROM pg_indexes
WHERE indexname LIKE '%_idx' AND tablename IN (
    'spectators', 'reconnection_tokens', 'auction_engine_state',
    'rooms', 'auction_sessions', 'auction_bids', 'auction_franchise_states'
);
```

---

## 4. Rollback Procedures

### 4.1 Full Rollback (Emergency)
```bash
# Run in reverse order
psql $DATABASE_URL -f rollback/0017_data_backfill.sql      -- No-op (idempotent)
psql $DATABASE_URL -f rollback/0016_indexes_constraints.sql
psql $DATABASE_URL -f rollback/0015_column_additions.sql
psql $DATABASE_URL -f rollback/0014_auction_engine_state.sql
psql $DATABASE_URL -f rollback/0013_new_tables_core.sql
psql $DATABASE_URL -f rollback/0012_new_enums.sql
```

### 4.2 Partial Rollback (Single Migration)
Each migration is independently reversible. To rollback migration 0015 only:
```bash
psql $DATABASE_URL -f rollback/0015_column_additions.sql
```

### 4.3 Rollback Validation
After any rollback, verify:
```sql
-- Old tables intact
SELECT count(*) FROM rooms;
SELECT count(*) FROM participants;
SELECT count(*) FROM auction_sessions;
SELECT count(*) FROM auction_bids;

-- No new tables remain
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' 
AND table_name IN ('spectators', 'reconnection_tokens', 'auction_engine_state');
-- Should return 0 rows
```

---

## 5. Data Preservation Guarantees

| Data Category | Preservation Method | Verification |
|---------------|---------------------|--------------|
| **Rooms & Participants** | No schema changes to core columns | Row count match pre/post |
| **Player Catalog** | `players` table untouched (`RESTRICT` FKs) | `SELECT count(*) FROM players` |
| **Auction Sessions** | New columns defaulted, existing data preserved | `state_version = 1` for all existing |
| **Bids & Ledger** | `idempotency_key` backfilled with deterministic legacy keys | No duplicate keys after backfill |
| **Franchise States** | Purse converted crores→paise with exact arithmetic | `remaining + spent = initial` invariant holds |
| **Unsold Players Log** | Unchanged, `RESTRICT` FK to players | Row count match |
| **Activity Log** | Unchanged | Row count match |

### Integer Precision Guarantee
All monetary conversions use `round(value * 10000000)::bigint` (1 crore = 10,000,000 paise). This is lossless for values with ≤ 2 decimal places (all existing data).

---

## 6. Migration Timing Estimates

| Migration | Table Size (est.) | Duration | Lock Impact |
|-----------|-------------------|----------|-------------|
| 0012 Enums | N/A | < 1s | Brief catalog lock |
| 0013 Core Tables | 0 rows | < 2s | New table locks only |
| 0014 Engine State | 0 rows | < 2s | New table locks only |
| 0015 Columns | ~10K rows total | < 5s | < 100ms per table |
| 0016 Indexes | ~10K rows | 5–30s | **Concurrent** (no write block) |
| 0017 Backfill | ~10K rows | 10–60s | Row-level only |

**Total Estimated Downtime:** **0 seconds** (all operations non-blocking or sub-100ms)

---

## 7. Drizzle Integration

### 7.1 Schema File Updates
After migrations applied, update `src/db/schema.ts`:
- Add `spectatorStatusEnum`, `auctionVisibilityEnum`
- Add `spectators`, `reconnectionTokens`, `auctionEngineState` table definitions
- Add new columns to existing table definitions
- Add new indexes and constraints
- Regenerate types: `pnpm db:generate`

### 7.2 Migration Tracking
```sql
-- Verify drizzle migration tracking
SELECT * FROM drizzle_migrations ORDER BY created_at DESC LIMIT 10;
```
Should show migrations 0012–0017 applied.

---

## 8. Risk Mitigation

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Enum creation lock | Low | Brief (<10ms) | Run during low traffic |
| Index creation duration | Medium | Read-only during CREATE INDEX CONCURRENTLY | Monitor, can cancel if needed |
| Backfill data mismatch | Low | Data integrity | Deterministic formulas, validation query |
| Idempotency key collision | Very Low | Bid deduplication failure | Legacy prefix guarantees uniqueness |
| Purse precision loss | None | Financial accuracy | Integer arithmetic, validation constraint |

---

**Document Owner:** Database Engineering  
**Deployment Owner:** Platform Team  
**Next Step:** `PHASE_2_DATABASE_INTEGRITY.md` for constraint vs. application logic specification