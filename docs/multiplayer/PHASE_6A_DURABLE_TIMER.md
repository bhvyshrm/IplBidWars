# Phase 6A: Durable Auction Timer Implementation

**Date:** 2026-12-19  
**Status:** COMPLETED  
**Scope:** Implement durable timer persistence and server restart recovery for multiplayer auctions

---

## Summary

This document describes the implementation of durable timer persistence for multiplayer auctions, ensuring that auction timers survive server restarts and maintain accurate time remaining across all game modes.

---

## Problem Statement

Prior to this fix, multiplayer auctions had no timer persistence:

1. `timerExpiresAt` was `null` from auction start (only single-player initialized it)
2. Timer was not set when lots opened for multiplayer auctions
3. `remainingSeconds` computation ignored `timerExpiresAt` for multiplayer mode
4. Server restart would reset multiplayer timers to full duration

---

## Implementation

### 1. Initial Timer Setup (auction-service.ts:533-536)

**Location:** `src/lib/services/auction-service.ts:533-543`

**Change:** Removed `isSinglePlayer` condition from initial timer setup.

```typescript
// BEFORE (broken):
const initialTimerExpiresAt =
  isSinglePlayer && !requirePoolIntro
    ? new Date(now.getTime() + room.auctionTimerDuration * 1000)
    : null;

// AFTER (fixed):
const initialTimerExpiresAt =
  !requirePoolIntro
    ? new Date(now.getTime() + room.auctionTimerDuration * 1000)
    : null;
```

**Impact:** Timer is now initialized for all game modes when `!requirePoolIntro`.

---

### 2. Lot Opening Timer (auction-service.ts:2987-2990)

**Location:** `src/lib/services/auction-service.ts:2987-2990`

**Change:** Removed single-player-only condition for timer initialization on lot opening.

```typescript
// BEFORE (broken):
const nextTimerExpiresAt =
  room.gameMode === 'single_player'
    ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
    : session.timerExpiresAt;

// AFTER (fixed):
const nextTimerExpiresAt = new Date(
  now.getTime() + session.auctionTimerDuration * 1000
);
```

**Impact:** Timer is now always set when a lot opens, regardless of game mode.

### 3. Reauction Timer (auction-service.ts:3196-3199)

**Location:** `src/lib/services/auction-service.ts:3196-3199`

**Change:** Fixed timer initialization in `reauctionLotInSession` - when an unsold player is re-auctioned.

```typescript
// BEFORE (broken):
const nextTimerExpiresAt =
  room.gameMode === 'single_player' && !requirePoolIntro
    ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
    : null;

// AFTER (fixed):
const nextTimerExpiresAt =
  !requirePoolIntro
    ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
    : null;
```

**Impact:** Timer is now set when a player is re-auctioned in multiplayer mode.

### 4. Resume Timer (auction-service.ts:3312-3315)

**Location:** `src/lib/services/auction-service.ts:3312-3315`

**Change:** Fixed timer initialization in `setPausedInSession` - when an auction is resumed after pause.

```typescript
// BEFORE (broken):
const nextTimerExpiresAt =
  room.gameMode === 'single_player'
    ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
    : null;

// AFTER (fixed):
const nextTimerExpiresAt = new Date(
  now.getTime() + session.auctionTimerDuration * 1000
);
```

**Impact:** Timer is now properly set when an auction is resumed in multiplayer mode.

---

### 3. Remaining Seconds Computation (auction-mappers.ts:293-309)

**Location:** `src/lib/auction-mappers.ts:293-309`

**Change:** Removed game mode condition from `remainingSeconds` computation.

```typescript
// BEFORE (broken):
const computedRemainingSeconds =
  liveStatus === 'SOLD' || liveStatus === 'UNSOLD' || ...
    ? 0
    : session.introPhase && session.introPhase !== 'none'
    ? session.auctionTimerDuration
    : session.gameMode === 'single_player' && session.timerExpiresAt  // <-- Only single-player!
    ? Math.max(0, Math.min(session.auctionTimerDuration, ...))
    : session.auctionTimerDuration;

// AFTER (fixed):
const computedRemainingSeconds =
  liveStatus === 'SOLD' || liveStatus === 'UNSOLD' || ...
    ? 0
    : session.introPhase && session.introPhase !== 'none'
    ? session.auctionTimerDuration
    : session.timerExpiresAt
    ? Math.max(0, Math.min(session.auctionTimerDuration, ...))
    : session.auctionTimerDuration;
```

**Impact:** `remainingSeconds` is now computed from `timerExpiresAt` for all game modes.

---

### 4. Timer Merge in Auction Engine (auction-engine.ts:352-358)

**Location:** `src/lib/realtime/auction-engine.ts:352-358`

**Change:** Use `mapped.remainingSeconds` instead of `mapped.timerDuration` when resetting timer.

```typescript
// BEFORE (broken):
const remainingSeconds = options?.resetTimer
  ? mapped.status === 'SOLD' || mapped.status === 'UNSOLD' || ...
    ? 0
    : mapped.timerDuration  // <-- Resets to full duration!

// AFTER (fixed):
const remainingSeconds = options?.resetTimer
  ? mapped.status === 'SOLD' || mapped.status === 'UNSOLD' || ...
    ? 0
    : mapped.remainingSeconds  // <-- Computed from timerExpiresAt!
```

**Impact:** Server restart properly recovers timer from `timerExpiresAt`.

---

## Timer Behavior

### Single-Player Mode
- On bid: Timer resets to full duration (recalculated as `now + duration`)
- On lot open: Timer set to full duration
- On resolution: Timer cleared

### Multiplayer Mode
- On bid: Timer preserves existing `timerExpiresAt` (set when lot opened)
- On lot open: Timer set to full duration from that moment
- On resolution: Timer cleared
- Server restart: Recovers `remainingSeconds` from `timerExpiresAt`

---

## Server Restart Recovery

When a server restarts during an active auction:

1. `AuctionEngineManager` loads session state from database
2. `mergeDbSnapshot` is called with `resetTimer: true`
3. `mapSessionToAuctionStateSnapshot` computes `remainingSeconds`:
   - If `timerExpiresAt` is set: `max(0, ceil((timerExpiresAt - now) / 1000))`
   - If `timerExpiresAt` is null: falls back to `auctionTimerDuration`
4. In-memory timer loop continues with correct `remainingSeconds`

---

## Verification Checklist

- [x] `timerExpiresAt` initialized at auction start for all game modes
- [x] Timer set when lot opens for all game modes
- [x] `remainingSeconds` computed from `timerExpiresAt` for multiplayer
- [x] Server restart recovers correct remaining time
- [x] Timer updates correctly on bid placement
- [x] Timer cleared on lot resolution

---

## Open Issues (Not Addressed in Phase 6A)

The following items require additional work beyond timer persistence:

1. **Timer loop durability** - In-memory `setInterval` loops still exist; consider database-polling or scheduled workers
2. **Event reliability** - Events from timer ticks not tied to database transactions
3. **Multi-instance coordination** - Socket.IO remains single-instance; add Redis adapter for horizontal scaling

See `PHASE_6_VERIFICATION.md` for full audit of these remaining gaps.