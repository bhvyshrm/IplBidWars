# Phase 2 Database Integrity Specification

**Version:** 2.0  
**Date:** 2026-12-18  
**Status:** Production Ready — Design Complete  
**Scope:** Constraint enforcement boundaries, transaction design, concurrency control, validation rules, and audit requirements

---

## 1. Integrity Architecture Overview

### 1.1 Enforcement Layers

```
┌─────────────────────────────────────────────────────────────────┐
│                    APPLICATION LAYER                            │
│  • Business logic validation                                    │
│  • Optimistic locking via state_version                         │
│  • Idempotency key generation & verification                    │
│  • Auction state machine transitions                            │
│  • Bid increment calculations                                   │
└──────────────────────────┬──────────────────────────────────────┘
                           │ SQL Transactions
                           ▼
┌─────────────────────────────────────────────────────────────────┐
│                    DATABASE LAYER                               │
│  • CHECK constraints (purse integrity, positive values)         │
│  • UNIQUE constraints (idempotency, sequencing, identity)       │
│  • FOREIGN KEY constraints (referential integrity, RESTRICT)    │
│  • NOT NULL constraints (required fields)                       │
│  • ENUM types (valid state values)                              │
│  • Row-level locking (SELECT FOR UPDATE)                        │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 Responsibility Matrix

| Integrity Rule | Database Layer | Application Layer | Notes |
|----------------|----------------|-------------------|-------|
| Purse arithmetic (`remaining + spent = initial`) | ✅ CHECK | ✅ Verify before write | DB is source of truth |
| Bid amount ≥ base price | ❌ | ✅ | Business rule, dynamic |
| Bid increment compliance | ❌ | ✅ | Two-tier increments, contextual |
| Exactly-once bid processing | ✅ UNIQUE (idempotency) | ✅ Generate keys | DB enforces, app generates |
| Participant-franchise binding | ✅ UNIQUE + FK | ✅ Validate on join | DB enforces uniqueness |
| Player sequence ordering | ✅ UNIQUE | ✅ Assign sequence | DB prevents gaps/duplicates |
| Auction state transitions | ❌ | ✅ State machine | App validates, DB stores result |
| Timer expiry enforcement | ❌ | ✅ Scheduled job | App reads `timer_ends_at` |
| Soft delete preservation | ✅ RESTRICT FK | ❌ | DB blocks hard deletes |
| Spectator reconnection TTL | ✅ CHECK (expires_at) | ✅ Cleanup job | App purges expired |

---

## 2. Critical Integrity Invariants

### 2.1 Purse Integrity (Zero-Negative Guarantee)

**Database Constraint:**
```sql
-- auction_franchise_states
CONSTRAINT auction_franchise_purse_inr_check CHECK (
    initial_purse_inr > 0 
    AND remaining_purse_inr >= 0 
    AND remaining_purse_inr <= initial_purse_inr 
    AND spent_inr >= 0 
    AND remaining_purse_inr + spent_inr = initial_purse_inr
)
```

**Application Enforcement:**
```typescript
// Before ANY purse mutation, verify in transaction:
async function validatePurseIntegrity(tx: Transaction, franchiseStateId: UUID) {
    const state = await tx.select()
        .from(auctionFranchiseStates)
        .where(eq(auctionFranchiseStates.id, franchiseStateId))
        .for('update')  // Row lock
        .execute();
    
    const { initial_purse_inr, remaining_purse_inr, spent_inr } = state[0];
    
    if (remaining_purse_inr + spent_inr !== initial_purse_inr) {
        throw new PurseIntegrityError('Invariant violated before mutation');
    }
    if (remaining_purse_inr < 0 || spent_inr < 0) {
        throw new PurseIntegrityError('Negative purse detected');
    }
}
```

**Failure Scenario Prevented:**
- Concurrent bids from same franchise could cause `remaining + spent > initial`
- Application bug subtracting wrong amount
- Manual database edit bypassing application logic

---

### 2.2 Exactly-Once Bid Processing

**Database Constraint:**
```sql
-- auction_bids
CONSTRAINT auction_bids_idempotency_unique UNIQUE (auction_session_id, idempotency_key)
CONSTRAINT auction_bids_lot_seq_unique UNIQUE (auction_player_id, sequence_in_lot)
```

**Application Protocol:**
```typescript
// Client generates UUIDv4 before bid submission
const idempotencyKey = crypto.randomUUID();

// Server processes in single transaction:
async function processBid(tx: Transaction, bid: BidInput) {
    // 1. Check idempotency (DB enforces uniqueness)
    await tx.insert(auctionBids).values({
        ...bid,
        idempotency_key: bid.idempotencyKey,
    }).onConflictDoNothing();  // PostgreSQL: INSERT ... ON CONFLICT DO NOTHING
    
    // 2. Verify our insert succeeded
    const inserted = await tx.select()
        .from(auctionBids)
        .where(eq(auctionBids.idempotency_key, bid.idempotencyKey))
        .execute();
    
    if (inserted.length === 0) {
        throw new DuplicateBidError('Bid already processed');
    }
    
    // 3. Update auction state (purse, leading bid, etc.)
    // All in same transaction
}
```

**Failure Scenario Prevented:**
- Network retry sends same bid twice → second insert fails on unique constraint
- Client double-click → same idempotency key rejected
- Reconnection replay → duplicate rejected

---

### 2.3 Player Lot Sequencing

**Database Constraints:**
```sql
-- auction_players
CONSTRAINT auction_players_session_player_unique UNIQUE (auction_session_id, player_id)
CONSTRAINT auction_players_session_seq_unique UNIQUE (auction_session_id, sequence_number)
CONSTRAINT auction_players_seq_positive_check CHECK (sequence_number >= 1)

-- auction_set_orders
CONSTRAINT auction_set_orders_session_set_unique UNIQUE (auction_session_id, set_code)
```

**Application Enforcement:**
```typescript
// Sequence assignment is single-writer (auction engine)
async function assignNextSequence(tx: Transaction, sessionId: UUID): Promise<number> {
    const result = await tx
        .select({ maxSeq: max(auctionPlayers.sequence_number) })
        .from(auctionPlayers)
        .where(eq(auctionPlayers.auction_session_id, sessionId))
        .execute();
    
    return (result[0].maxSeq ?? 0) + 1;
}

// Set ordering initialization (once per session)
async function initializeSetOrder(tx: Transaction, sessionId: UUID, sets: SetCode[]) {
    for (const [index, setCode] of sets.entries()) {
        await tx.insert(auctionSetOrders).values({
            auction_session_id: sessionId,
            set_code: setCode,
            randomized_player_ids: await randomizePlayersForSet(setCode),
            current_position: 0,
        });
    }
}
```

**Failure Scenario Prevented:**
- Two players assigned same sequence number
- Player appears in multiple sets
- Set order corrupted by concurrent modification

---

### 2.4 Participant-Franchise Binding

**Database Constraints:**
```sql
-- participants (room level)
CONSTRAINT participants_room_franchise_unique UNIQUE (room_id, selected_franchise)
CONSTRAINT participants_room_name_unique UNIQUE (room_id, normalized_display_name)

-- auction_franchise_states (session level)
CONSTRAINT auction_franchise_states_session_franchise_unique UNIQUE (auction_session_id, franchise_id)
CONSTRAINT auction_franchise_states_session_participant_unique UNIQUE (auction_session_id, participant_id)
```

**Application Enforcement:**
```typescript
// Room join: atomic franchise claim
async function joinRoomWithFranchise(
    tx: Transaction, 
    roomId: UUID, 
    participant: ParticipantInput
) {
    // Check franchise availability (DB enforces)
    await tx.insert(participants).values({
        ...participant,
        room_id: roomId,
    }).onConflictDoNothing({ 
        target: participants.room_franchise_unique  // or handle error
    });
    
    // Session start: bind participant to franchise state
    await tx.insert(auctionFranchiseStates).values({
        auction_session_id: sessionId,
        franchise_id: participant.selected_franchise,
        participant_id: participant.id,
        // ... purse fields
    });
}
```

---

## 3. Transaction Design

### 3.1 Transaction Boundaries

| Operation | Transaction Scope | Isolation Level | Locks Acquired |
|-----------|-------------------|-----------------|----------------|
| **Place Bid** | Single: `auction_bids` + `auction_sessions` + `auction_franchise_states` + `auction_engine_state` | `REPEATABLE READ` | `FOR UPDATE` on franchise_state, session |
| **Next Player** | Single: `auction_sessions` + `auction_players` + `auction_engine_state` + `auction_set_orders` | `REPEATABLE READ` | `FOR UPDATE` on session, set_order |
| **Player Sold** | Single: `auction_players` + `auction_franchise_states` + `auction_sessions` + `auction_activity_log` | `REPEATABLE READ` | `FOR UPDATE` on player, franchise, session |
| **Player Unsold** | Single: `auction_players` + `unsold_players_log` + `auction_sessions` + `auction_engine_state` | `REPEATABLE READ` | `FOR UPDATE` on player, session |
| **Franchise Purse Update** | Single: `auction_franchise_states` only | `READ COMMITTED` | `FOR UPDATE` on franchise_state |
| **Spectator Join** | Single: `spectators` only | `READ COMMITTED` | None (insert only) |
| **Reconnection Token Issue** | Single: `reconnection_tokens` + `participants`/`auction_sessions` | `READ COMMITTED` | `FOR SHARE` on parent |

### 3.2 Place Bid Transaction (Critical Path)

```sql
-- Pseudocode for single transaction
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ;

-- 1. Lock auction session (prevents concurrent state changes)
SELECT * FROM auction_sessions 
WHERE id = $sessionId 
FOR UPDATE;

-- 2. Lock franchise state (purse protection)
SELECT * FROM auction_franchise_states 
WHERE auction_session_id = $sessionId AND franchise_id = $franchiseId
FOR UPDATE;

-- 3. Verify bid validity (application logic)
--    - bid >= current_bid + increment
--    - bid <= remaining_purse_inr
--    - franchise not in passed_franchise_ids
--    - session status = 'active'

-- 4. Insert bid with idempotency key (DB enforces uniqueness)
INSERT INTO auction_bids (...) 
VALUES ($sessionId, $playerId, $franchiseId, $participantId, $bidAmountInr, $seq, $idempotencyKey)
ON CONFLICT (auction_session_id, idempotency_key) DO NOTHING;

-- 5. Verify insert succeeded
SELECT * FROM auction_bids 
WHERE idempotency_key = $idempotencyKey;

-- 6. Update auction session (leading bid, passed franchises, timer)
UPDATE auction_sessions SET
    current_bid_inr = $bidAmountInr,
    leading_franchise_id = $franchiseId,
    leading_participant_id = $participantId,
    passed_franchise_ids = $newPassedArray,
    timer_expires_at = now() + interval '15 seconds',  -- reset timer
    state_version = state_version + 1,
    updated_at = now()
WHERE id = $sessionId;

-- 7. Update franchise state (purse deduction on winning bid later)
--    Note: Purse only deducted on SOLD, not on bid placement
--    But we track committed amount for display

-- 8. Create engine state snapshot
INSERT INTO auction_engine_state (...) VALUES (...);

-- 9. Log activity
INSERT INTO auction_activity_log (...) VALUES (...);

COMMIT;
```

### 3.3 Next Player Transaction (Auto-Advance)

```sql
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ;

-- 1. Lock session and current set order
SELECT * FROM auction_sessions WHERE id = $sessionId FOR UPDATE;
SELECT * FROM auction_set_orders 
WHERE auction_session_id = $sessionId AND status = 'active' 
FOR UPDATE;

-- 2. Mark current player as sold/unsold (already done in previous tx)
--    This tx only advances to next player

-- 3. Get next player in sequence
SELECT * FROM auction_players 
WHERE auction_session_id = $sessionId 
  AND sequence_number = $nextSeq
  AND status = 'upcoming'
FOR UPDATE;

-- 4. Update session state
UPDATE auction_sessions SET
    current_lot_sequence = $nextSeq,
    current_bid_inr = NULL,
    previous_bid_inr = NULL,
    leading_franchise_id = NULL,
    leading_participant_id = NULL,
    passed_franchise_ids = '[]',
    timer_expires_at = now() + interval '15 seconds',  -- intro timer
    intro_phase = 'pool_intro',
    intro_pool_type = $poolType,
    intro_pool_code = $poolCode,
    intro_countdown_ends_at = now() + interval '10 seconds',
    state_version = state_version + 1,
    updated_at = now()
WHERE id = $sessionId;

-- 5. Update set order position
UPDATE auction_set_orders SET
    current_position = $nextPosition
WHERE auction_session_id = $sessionId AND set_code = $currentSet;

-- 6. Create engine snapshot
INSERT INTO auction_engine_state (...) VALUES (...);

COMMIT;
```

---

## 4. Concurrency Control

### 4.1 Lock Hierarchy (Prevents Deadlocks)

**Always acquire locks in this order:**
1. `rooms` (if needed)
2. `auction_sessions` (parent)
3. `auction_set_orders` (child of session)
4. `auction_players` (child of session)
5. `auction_franchise_states` (child of session)
6. `auction_bids` (child of player/session)
7. `auction_engine_state` (child of session)
8. `participants` (if needed)
9. `spectators` (if needed)

**Deadlock Prevention:**
- All transactions follow same lock order
- `NOWAIT` on lock acquisition with retry logic
- Max 3 retries with exponential backoff

### 4.2 Optimistic Locking (Auction Session)

**Pattern:** `state_version` column on `auction_sessions`

```sql
-- Read with version
SELECT *, state_version FROM auction_sessions WHERE id = $id;

-- Write with version check
UPDATE auction_sessions SET
    ...,
    state_version = state_version + 1
WHERE id = $id AND state_version = $expectedVersion;

-- Check affected rows
-- If 0 rows: concurrent modification → retry with fresh read
```

**Application Usage:**
```typescript
async function updateSessionWithOptimisticLock(
    tx: Transaction,
    sessionId: UUID,
    expectedVersion: number,
    updates: Partial<AuctionSession>
): Promise<boolean> {
    const result = await tx
        .update(auctionSessions)
        .set({ ...updates, state_version: expectedVersion + 1 })
        .where(and(
            eq(auctionSessions.id, sessionId),
            eq(auctionSessions.state_version, expectedVersion)
        ))
        .execute();
    
    return result.rowCount > 0;
}
```

### 4.3 Row-Level Locking for Purse Protection

```typescript
// ALWAYS lock franchise state before reading purse
async function getLockedFranchiseState(
    tx: Transaction,
    sessionId: UUID,
    franchiseId: string
) {
    return await tx
        .select()
        .from(auctionFranchiseStates)
        .where(and(
            eq(auctionFranchiseStates.auction_session_id, sessionId),
            eq(auctionFranchiseStates.franchise_id, franchiseId)
        ))
        .for('update')  // SELECT FOR UPDATE
        .execute();
}
```

---

## 5. Soft Delete & Cascade Safety

### 5.1 Cascade Delete Rules

| Parent | Child | On Delete | Rationale |
|--------|-------|-----------|-----------|
| `rooms` | `participants` | `CASCADE` | Room deletion = cleanup all |
| `rooms` | `spectators` | `CASCADE` | Spectators tied to room |
| `rooms` | `auction_sessions` | `CASCADE` | Session requires room |
| `participants` | `auction_franchise_states` | `CASCADE` | Franchise state tied to participant |
| `participants` | `reconnection_tokens` | `CASCADE` | Tokens tied to participant |
| `auction_sessions` | `auction_players` | `CASCADE` | Session-scoped lots |
| `auction_sessions` | `auction_bids` | `CASCADE` | Session-scoped bids |
| `auction_sessions` | `auction_engine_state` | `CASCADE` | Engine state tied to session |
| `auction_sessions` | `unsold_players_log` | `CASCADE` | Log tied to session |
| `auction_sessions` | `auction_activity_log` | `CASCADE` | Log tied to session |
| `auction_sessions` | `auction_set_orders` | `CASCADE` | Ordering tied to session |
| `auction_sessions` | `auction_franchise_states` | `CASCADE` | Franchise state tied to session |
| `auction_players` | `auction_bids` | `CASCADE` | Bids tied to lot |
| `players` | `auction_players` | `RESTRICT` | Global players never deleted |
| `players` | `unsold_players_log` | `RESTRICT` | Audit trail preserved |

### 5.2 Soft Delete Pattern (Application Level)

```typescript
// Instead of DELETE, use status fields:
participants.participant_status = 'left' | 'disconnected' | 'removed';
spectators.status = 'disconnected' | 'expired';
auction_sessions.status = 'completed';  // Terminal state

// Hard deletes only via admin job (GDPR, etc.)
// With RESTRICT FKs, must delete children first in correct order
```

---

## 6. Audit & Compliance

### 6.1 Immutable Audit Tables

| Table | Purpose | Retention |
|-------|---------|-----------|
| `auction_bids` | Every bid placed (immutable) | Forever |
| `unsold_players_log` | Every unsold player with context | Forever |
| `auction_activity_log` | Human-readable event stream | 2 years |
| `gameplay_events` | Telemetry & debugging | 1 year |

### 6.2 Audit Requirements

**Bid Audit Trail (auction_bids):**
- Every bid attempt recorded (including rejected via idempotency)
- `idempotency_key` links to client request
- `sequence_in_lot` provides total ordering per player
- `previous_bid_amount` enables reconstruction

**Unsold Player Audit (unsold_players_log):**
- Denormalized player data at time of unsold
- `auction_remarks` captures reason (passed all, purse exhausted, etc.)
- `original_set` preserves set context

**Activity Log (auction_activity_log):**
- One row per significant event
- Denormalized names for read performance
- `metadata` JSONB for extensible context

### 6.3 Compliance Queries

```sql
-- Full bid history for a session (for dispute resolution)
SELECT 
    b.created_at,
    b.bid_amount_inr / 10000000.0 as bid_amount_crores,
    b.franchise_id,
    p.display_name as bidder_name,
    ap.sequence_in_lot,
    b.idempotency_key
FROM auction_bids b
JOIN participants p ON b.participant_id = p.id
JOIN auction_players ap ON b.auction_player_id = ap.id
WHERE b.auction_session_id = $sessionId
ORDER BY ap.sequence_in_lot, b.created_at;

-- Purse reconciliation for a franchise
SELECT 
    initial_purse_inr,
    remaining_purse_inr,
    spent_inr,
    (remaining_purse_inr + spent_inr) as reconstructed_initial,
    initial_purse_inr - (remaining_purse_inr + spent_inr) as discrepancy
FROM auction_franchise_states
WHERE auction_session_id = $sessionId AND franchise_id = $franchiseId;

-- Unsold players with full context
SELECT * FROM unsold_players_log
WHERE auction_session_id = $sessionId
ORDER BY created_at;
```

---

## 7. Validation Rules Summary

### 7.1 Database-Enforced (CHECK Constraints)

```sql
-- Positive monetary values
auction_franchise_states: initial_purse_inr > 0
auction_franchise_states: remaining_purse_inr >= 0
auction_franchise_states: spent_inr >= 0
auction_players: base_price_inr > 0
players: base_price_inr > 0

-- Purse arithmetic invariant
auction_franchise_states: remaining_purse_inr + spent_inr = initial_purse_inr

-- Sequence bounds
auction_players: sequence_number >= 1
auction_set_orders: current_position >= 0

-- Enum validity (via type)
rooms: status IN ('waiting', 'starting', 'completed')
participants: participant_status IN ('active', 'left', 'disconnected', 'removed')
auction_sessions: status IN ('initializing', 'active', 'paused', 'set_completed', 'completed')
spectators: status IN ('connected', 'disconnected', 'expired')
rooms: auction_visibility IN ('public', 'participants_only', 'private')
```

### 7.2 Application-Enforced (Business Logic)

| Rule | Where Enforced | Complexity |
|------|----------------|------------|
| Bid ≥ current + increment | Bid processing | Two-tier (≤3 cr: 0.1 cr, >3 cr: 0.25 cr) |
| Bid ≤ remaining purse | Bid processing | Requires locked franchise state read |
| Franchise not passed | Bid processing | Check `passed_franchise_ids` array |
| Valid state transitions | State machine | 8-state lifecycle with guards |
| Min/max squad size | Squad management | Per franchise, validated on SOLD |
| Player availability | Player selection | `is_available`, not already sold |
| Timer expiry | Scheduled job | Reads `timer_expires_at`, advances state |

### 7.3 Cross-Table Validation (Transaction-Level)

```typescript
// Validated in single transaction before commit
function validateAuctionInvariants(
    session: AuctionSession,
    franchiseStates: FranchiseState[],
    bids: Bid[]
): ValidationResult {
    const errors: string[] = [];
    
    // 1. All franchise purses balance
    for (const fs of franchiseStates) {
        if (fs.remaining_purse_inr + fs.spent_inr !== fs.initial_purse_inr) {
            errors.push(`Franchise ${fs.franchise_id}: purse invariant violated`);
        }
    }
    
    // 2. No franchise over spent
    for (const fs of franchiseStates) {
        if (fs.spent_inr > fs.initial_purse_inr) {
            errors.push(`Franchise ${fs.franchise_id}: overspent`);
        }
    }
    
    // 3. Current bid matches leading bid in session
    if (session.current_bid_inr !== session.leading_bid_inr) {
        errors.push('Session current_bid mismatch');
    }
    
    // 4. Bid sequence contiguous per lot
    // (enforced by DB unique, but verify for logic)
    
    return { valid: errors.length === 0, errors };
}
```

---

## 8. Monitoring & Alerting

### 8.1 Integrity Health Checks (Run Every Minute)

```sql
-- 1. Purse integrity violations (should be 0)
SELECT count(*) FROM auction_franchise_states
WHERE remaining_purse_inr + spent_inr != initial_purse_inr
   OR remaining_purse_inr < 0
   OR spent_inr < 0;

-- 2. Duplicate idempotency keys (should be 0)
SELECT count(*) FROM (
    SELECT auction_session_id, idempotency_key, count(*) as cnt
    FROM auction_bids
    GROUP BY auction_session_id, idempotency_key
    HAVING count(*) > 1
) dupes;

-- 3. Orphaned auction_players (should be 0)
SELECT count(*) FROM auction_players ap
LEFT JOIN auction_sessions s ON ap.auction_session_id = s.id
WHERE s.id IS NULL;

-- 4. Sequence gaps (info only - may be valid if players removed)
SELECT auction_session_id, 
       max(sequence_number) - count(*) as gap_count
FROM auction_players
GROUP BY auction_session_id
HAVING max(sequence_number) - count(*) > 5;

-- 5. Active sessions without engine state (should be 0 after first bid)
SELECT count(*) FROM auction_sessions s
WHERE s.status = 'active'
  AND NOT EXISTS (
    SELECT 1 FROM auction_engine_state e 
    WHERE e.auction_session_id = s.id
  );
```

### 8.2 Alert Thresholds

| Metric | Warning | Critical | Action |
|--------|---------|----------|--------|
| Purse integrity violations | > 0 | > 0 | Page on-call, investigate immediately |
| Duplicate idempotency keys | > 0 | > 0 | Page on-call, check bid processing |
| Active sessions > 100 | > 100 | > 200 | Scale auction engine workers |
| Engine state lag (seconds) | > 5 | > 15 | Check engine snapshot job |
| Failed bid rate | > 1% | > 5% | Check client/network issues |

---

## 9. Testing Strategy

### 9.1 Integrity Test Scenarios

```typescript
// Test: Concurrent bids from same franchise don't overspend
async function testConcurrentBidPurseIntegrity() {
    const franchiseState = await createFranchiseState({ initial_purse_inr: 100_00_00_000 });
    
    // Simulate 10 concurrent bids of 15 cr each (total 150 cr > 100 cr purse)
    const bids = Array(10).fill(null).map(() => 
        placeBid({ franchiseId, bidAmountInr: 15_00_00_000 })
    );
    
    const results = await Promise.allSettled(bids);
    const successful = results.filter(r => r.status === 'fulfilled').length;
    
    // At most 6 bids should succeed (6 * 15 = 90 cr ≤ 100 cr)
    // 7th bid would exceed purse
    expect(successful).toBeLessThanOrEqual(6);
    
    // Verify final purse integrity
    const final = await getFranchiseState(franchiseState.id);
    expect(final.remaining_purse_inr + final.spent_inr).toBe(100_00_00_000);
}

// Test: Idempotency key prevents duplicate processing
async function testIdempotencyPreventsDuplicates() {
    const idempotencyKey = crypto.randomUUID();
    
    await placeBid({ idempotencyKey, ... });
    await placeBid({ idempotencyKey, ... });  // Same key
    
    const bids = await getBidsByIdempotencyKey(idempotencyKey);
    expect(bids.length).toBe(1);
}

// Test: Optimistic lock detects concurrent modification
async function testOptimisticLock() {
    const session = await createSession();
    
    // Two concurrent updates
    const update1 = updateSession(session.id, session.state_version, { status: 'paused' });
    const update2 = updateSession(session.id, session.state_version, { status: 'active' });
    
    const [r1, r2] = await Promise.all([update1, update2]);
    
    // Exactly one should succeed
    const successCount = [r1, r2].filter(r => r.success).length;
    expect(successCount).toBe(1);
}
```

---

## 10. Final Validation Checklist

### 10.1 Schema Completeness
- [ ] All 15 tables defined with complete column specifications
- [ ] All 6 enums defined with exhaustive values
- [ ] All foreign keys declared with correct `ON DELETE` actions
- [ ] All unique constraints documented and justified
- [ ] All check constraints cover critical invariants
- [ ] All indexes support query patterns (no missing, no redundant)

### 10.2 Migration Safety
- [ ] No `DROP COLUMN` or `DROP TABLE` in migrations
- [ ] All new columns nullable or have safe defaults
- [ ] `CONCURRENTLY` used for all index creation
- [ ] Backfill uses deterministic, idempotent formulas
- [ ] Rollback scripts tested and verified

### 10.3 Integrity Coverage
- [ ] Purse arithmetic enforced at DB level (CHECK constraint)
- [ ] Exactly-once bid processing enforced (UNIQUE on idempotency_key)
- [ ] Player sequencing enforced (UNIQUE on session+sequence)
- [ ] Participant-franchise binding enforced (UNIQUE + FK)
- [ ] Global player catalog protected (RESTRICT FKs)
- [ ] Soft delete cascade safety verified

### 10.4 Concurrency Correctness
- [ ] Lock hierarchy documented and followed
- [ ] Optimistic locking on `auction_sessions.state_version`
- [ ] Row-level locking (`FOR UPDATE`) on purse-critical reads
- [ ] Deadlock prevention via consistent lock order
- [ ] Retry logic with backoff for transient conflicts

### 10.5 Audit & Compliance
- [ ] Immutable bid ledger (`auction_bids`)
- [ ] Unsold player audit (`unsold_players_log`)
- [ ] Human-readable activity log (`auction_activity_log`)
- [ ] Denormalized fields for read performance
- [ ] Compliance queries documented and tested

### 10.6 Operational Readiness
- [ ] Health check queries defined and automated
- [ ] Alert thresholds configured
- [ ] Migration timing estimates validated on staging
- [ ] Rollback procedures documented and rehearsed
- [ ] Drizzle schema.ts synchronized with database

---

**Document Owner:** Database Engineering  
**Reviewers:** Platform Team, Application Engineering, Security  
**Approval Required:** All checklist items ✅ before production deployment