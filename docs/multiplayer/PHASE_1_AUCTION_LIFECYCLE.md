# Phase 1 Auction Lifecycle & State Machine

**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Draft for Review

---

## 1. Overview

This document specifies the complete auction lifecycle, state machine transitions, timing mechanics, and concurrency handling for Phase 1 multiplayer auctions. The design ensures strict parity between single-player and multiplayer auction experiences while providing deterministic server-authoritative state management.

---

## 2. Auction Lifecycle States

The multiplayer auction progresses through 8 distinct states stored in `auction_sessions.status`:

```
┌─────────────┐
│   PENDING   │ (Created, waiting for participants & host to start)
└──────┬──────┘
       │ Host clicks "Start Auction" / Ready countdown
       ▼
┌─────────────┐
│ POOL_INTRO  │ (5s broadcast countdown, pre-auction pool briefing)
└──────┬──────┘
       │ Auto-advance after 5s or skip
       ▼
┌─────────────┐
│  ACTIVE     │ (Normal bidding on current player lot)
└──────┬──────┘
       ├──► [PAUSED] (Host paused or host/participant disconnected)
       ├──► [HAMMER_1] (5s remaining)
       ├──► [HAMMER_2] (2.5s remaining)
       ├──► [HAMMER_3] (1s remaining)
       ├──► [SOLD] (Hammer drops, player won)
       └──► [UNSOLD] (Timer expires with no bids, logged to unsold table)
       │
       │ (When all players in set exhausted)
       ▼
┌─────────────┐
│SET_COMPLETED│ (Summary of set results, 5s transition)
└──────┬──────┘
       │ (When all sets exhausted or host triggers end)
       ▼
┌─────────────┐
│ COMPLETED   │ (Final summary, squads locked, leaderboards saved)
└─────────────┘
```

### State Definitions

| State | Description | Duration / Trigger | Allowed Actions |
|-------|-------------|--------------------|-----------------|
| `PENDING` | Room created, players joining/readying | Until host starts | Join, Leave, Ready, Host Start |
| `POOL_INTRO` | Pre-auction pool briefing & 5s countdown | 5 seconds fixed | View briefing, Chat |
| `ACTIVE` | Active bidding on current player lot | Timer driven (30s default) | Bid, Pass, Host Pause |
| `PAUSED` | Auction paused by host or disconnection | Until host resumes | Host Resume, Chat |
| `SOLD` | Player won by highest bidder | 5 seconds (spotlight transition) | View result |
| `UNSOLD` | Player passed by all participants | 2.5 seconds (spotlight transition) | View result |
| `SET_COMPLETED`| Current player set finished | 5 seconds | View set summary |
| `COMPLETED` | All sets finished, auction over | Permanent until room closed | View final squads |

---

## 3. State Machine & Transition Rules

### 3.1 Valid State Transitions

```typescript
const VALID_TRANSITIONS: Record<AuctionStatus, AuctionStatus[]> = {
  PENDING: ['POOL_INTRO'],
  POOL_INTRO: ['ACTIVE', 'COMPLETED'],
  ACTIVE: ['PAUSED', 'SOLD', 'UNSOLD', 'SET_COMPLETED', 'COMPLETED'],
  PAUSED: ['ACTIVE', 'COMPLETED'],
  SOLD: ['ACTIVE', 'SET_COMPLETED', 'COMPLETED'],
  UNSOLD: ['ACTIVE', 'SET_COMPLETED', 'COMPLETED'],
  SET_COMPLETED: ['ACTIVE', 'COMPLETED'],
  COMPLETED: []
};

function canTransition(current: AuctionStatus, next: AuctionStatus): boolean {
  return VALID_TRANSITIONS[current]?.includes(next) ?? false;
}
```

### 3.2 Hammer Stages & Timer Mechanics

Timer countdown operates on server-authoritative ticks (1-second intervals):

```
Time Remaining: 30s ──► 5s ──► 2.5s ──► 1s ──► 0s
Hammer Stage:    0  ──►  1  ──►   2   ──►  3  ──► SOLD/UNSOLD
```

- **Stage 0 (`remaining > 5s`):** Normal bidding. Any valid bid resets timer to 30s (or room config).
- **Stage 1 (`remaining <= 5s`):** Hammer Stage 1 ("Going once..."). Broadcasts `auction:hammer_stage`.
- **Stage 2 (`remaining <= 2.5s`):** Hammer Stage 2 ("Going twice..."). Broadcasts `auction:hammer_stage`.
- **Stage 3 (`remaining <= 1s`):** Hammer Stage 3 ("Sold / Going down..."). Broadcasts `auction:hammer_stage`.
- **Expiry (`remaining === 0`):**
  - If bids exist: State transitions to `SOLD`. Winner recorded, purse deducted, squad slot added.
  - If no bids exist: State transitions to `UNSOLD`. Logged to `unsold_players_log`, added to Set O (unclaimed).

---

## 4. Auction Initialization & Set Sequencing

### 4.1 Player Set Sequencing

Players are grouped into sets (e.g., Marquee, Set 1 - Batters, Set 2 - Bowlers, Set 3 - All-Rounders, Set 4 - Wicketkeepers, Set 5 - Uncapped, Set O - Unsold Re-auction).

**Strict Ordering Rule (Enforced in Database & Engine):**
1. Sets must be processed in order (`auction_set_orders.set_index`).
2. Within a set, players follow strict sequential order (`auction_set_orders.player_order`).
3. Skipping players is prohibited unless explicitly marked as bypassed by host (rare edge case).

```typescript
async function getNextPlayer(sessionId: string): Promise<Player | null> {
  // Query auction_players for next UPCOMING player in current set
  // If set exhausted, advance to next set
  // If all sets exhausted, transition to COMPLETED
}
```

---

## 5. Bidding Rules & Validation

### 5.1 Two-Tier Bid Increments

| Current Bid Range | Minimum Bid Increment |
|-------------------|----------------------|
| Under ₹1.00 Cr (< 100,000,000 paise) | ₹10 Lakhs (10,000,000 paise) |
| At or above ₹1.00 Cr (>= 100,000,000 paise) | ₹25 Lakhs (25,000,000 paise) |

```typescript
function calculateMinimumNextBid(currentBid: number, basePrice: number): number {
  const effectiveBid = currentBid === 0 ? basePrice : currentBid;
  const increment = effectiveBid < 100_000_000 ? 10_000_000 : 25_000_000;
  return effectiveBid + increment;
}
```

### 5.2 Franchise Validation Rules

Before a bid is accepted, the `AuctionEngine` validates:
1. **Purse Constraint:** `franchise.remainingPurse >= proposedBid`
2. **Squad Size Constraint:** `franchise.squadCount < 25`
3. **Overseas Limit Constraint:** If player is overseas and `franchise.overseasCount >= 7`, **REJECT** (`OVERSEAS_LIMIT_REACHED`).
4. **Turn / Order Constraint:** Bidding is open (English auction style) — any online participant can bid as long as they meet the increment and constraints.

---

## 6. Concurrency & Transaction Safety

### 6.1 Database Row Locking

To prevent race conditions during simultaneous bids:

```typescript
const result = await db.transaction(async (tx) => {
  // 1. Lock session row
  const [session] = await tx.select()
    .from(auctionSessions)
    .where(eq(auctionSessions.id, sessionId))
    .for('update');
    
  // 2. Lock bidder franchise state
  const [franchiseState] = await tx.select()
    .from(auctionFranchiseStates)
    .where(and(
      eq(auctionFranchiseStates.sessionId, sessionId),
      eq(auctionFranchiseStates.franchiseId, franchiseId)
    ))
    .for('update');
    
  // 3. Validate constraints against locked rows
  // 4. Insert bid
  // 5. Update franchise purse and session current bid
  // 6. Commit transaction
});
```

---

## 7. Re-auction & Unsold Players (Set O)

### 7.1 Unsold Workflow

1. When a player receives 0 bids and timer expires:
   - State -> `UNSOLD`
   - Insert into `unsold_players_log`
   - Mark `auction_players.status = 'UNSOLD'`
2. **Re-auction Phase (Set O):**
   - After all regular sets are completed, the system initiates Set O (Unsold Re-auction).
   - Unsold players are presented again in a condensed format (faster timer, e.g., 15s).
   - If unsold again, they remain unsold permanently.

---

## 8. Error Handling & Edge Cases

| Edge Case | Detection | Resolution |
|-----------|-----------|------------|
| **Simultaneous Bids (Tie)** | Two bids arrive within 5ms of each other | Database `idempotencyKey` UNIQUE constraint or transaction serializability order ensures first commit wins. Second bid receives `BID_TOO_LOW` (since first bid raised the threshold). |
| **Host Disconnect** | Host websocket drops | 60s grace period. If host does not reconnect, auction pauses (`auction:paused`) and ownership transfers to oldest active co-host or room creator. |
| **Participant Disconnect** | Participant websocket drops | 30s grace period. AI takeover triggered. AI auto-passes or bids according to franchise strategy profile. |
| **Database Failure during Bid** | Transaction error / timeout | Circuit breaker trips. Bid rejected with `ENGINE_UNAVAILABLE`. Client prompts user to retry. |

---

**Document Owner:** Auction Engine Engineering Team  
**Next Review:** Phase 1 Implementation Kickoff