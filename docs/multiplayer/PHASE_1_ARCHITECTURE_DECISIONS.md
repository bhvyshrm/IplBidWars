# Phase 1 Architecture Decisions

**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Draft for Review

---

## 1. Executive Summary

This document captures the architectural decisions for Phase 1 multiplayer support in IPL Bid Wars. Phase 1 introduces real-time multiplayer auction capabilities while preserving full backward compatibility with the existing single-player mode.

**Core Philosophy:** Hybrid architecture with PostgreSQL as the single source of truth, persistent Socket.IO connections for real-time updates, and REST API as fallback/observer path.

---

## 2. Multiplayer Requirements Definition

### 2.1 Core Requirements

| ID | Requirement | Priority | Notes |
|----|-------------|----------|-------|
| MR-01 | 2–10 human participants per auction room | P0 | Max 10 franchises (aligned with IPL) |
| MR-02 | Mixed human + AI participants | P0 | AI fills empty franchise slots |
| MR-03 | Real-time bid/auction synchronization | P0 | Sub-200ms latency target |
| MR-04 | Host controls (start, pause, resume, end) | P0 | Single designated host per room |
| MR-05 | Participant disconnection/reconnection handling | P0 | 30s grace period, state preservation |
| MR-06 | Spectator/observer mode | P1 | Read-only, no bid capability |
| MR-07 | Cross-tab/multi-device session support | P1 | Single logical participant per user |
| MR-08 | Auction state persistence & recovery | P0 | Crash recovery within 5s |

### 2.2 Non-Functional Requirements

| ID | Requirement | Target |
|----|-------------|--------|
| NFR-01 | Bid acknowledgment latency | < 200ms p99 |
| NFR-02 | State sync on reconnection | < 2s |
| NFR-03 | Concurrent rooms supported | 100+ |
| NFR-04 | Participants per room | 10 |
| NFR-05 | Auction duration (full) | 2–4 hours |
| NFR-06 | Database write throughput | 500 writes/sec peak |

---

## 3. Existing Architecture Classification

Based on Phase 0 System Audit (`PHASE_0_SYSTEM_AUDIT.md`), here is the classification of existing components:

### 3.1 REUSABLE AS-IS (No Changes Required)

| Component | Path | Reason |
|-----------|------|--------|
| Database Schema (12 tables, 4 enums) | `src/db/schema.ts` | Verified 1:1 with migrations, supports all Phase 1 needs |
| Drizzle ORM Configuration | `drizzle.config.ts` | Works with Neon PostgreSQL |
| Player Data Models | `src/lib/types.ts` | Shared between single/multiplayer |
| Auction Service Core Logic | `src/lib/services/auction-service.ts` | Contains all auction rules, bid validation, AI logic |
| Room Service (partial) | `src/lib/services/room-service.ts` | Room CRUD, settings, participant management (except `leaveRoom`) |
| Socket Event Types | `src/lib/realtime/events.ts` | Complete typed event definitions |
| Client Socket Hook | `src/lib/realtime/use-room-socket.ts` | Reconnection logic, typed events, optimistic updates |

### 3.2 REQUIRES MODERATE MODIFICATION

| Component | Path | Required Changes |
|-----------|------|------------------|
| Room Service `leaveRoom()` | `src/lib/services/room-service.ts:1045` | **CRITICAL**: Remove cascade delete; implement soft-leave with state preservation |
| Room Service `getRoomWithParticipants()` | `src/lib/services/room-service.ts` | Add auction session join, spectator count |
| Auction Service | `src/lib/services/auction-service.ts` | Add multiplayer entry points, idempotency for concurrent bids, host-only actions |
| Auction Engine (In-Memory) | `src/lib/realtime/auction-engine.ts` | Replace singleton with per-room instances, add DB reconciliation, fix timer drift |
| Socket Server | `server/create-socket-server.ts` | Authentication middleware, room namespaces, presence tracking, internal webhook auth |

### 3.3 REQUIRES SIGNIFICANT REWRITE / NEW

| Component | Description |
|-----------|-------------|
| **Multiplayer REST API Routes** | New `/api/multiplayer/*` endpoints for bid, pass, next, resolve, pause, reauction, host actions |
| **AuctionEngineManager (per-room)** | Replace global singleton with `Map<roomId, AuctionEngine>` for horizontal scaling |
| **Presence & Reconnection Service** | New service for multi-tab sync, grace period handling, state hydration |
| **Spectator/Observer Path** | Read-only WebSocket channel + REST fallback |
| **Host Authority Service** | Authorization layer for host-only actions (start, pause, force-next, end) |
| **Bid Conflict Resolution** | Optimistic locking + server-side arbitration for concurrent bids |

### 3.4 SINGLE-PLAYER PRESERVATION STRATEGY

```
┌─────────────────────────────────────────────────────────────────┐
│                    APPLICATION LAYER                            │
├─────────────────────────────┬───────────────────────────────────┤
│      SINGLE-PLAYER          │         MULTIPLAYER               │
│  (Existing, Unchanged)      │         (New Phase 1)             │
├─────────────────────────────┼───────────────────────────────────┤
│  • /api/auction/*           │  • /api/multiplayer/*             │
│  • Local AuctionEngine      │  • Socket.IO Real-time            │
│  • No persistence needed    │  • PostgreSQL Source of Truth     │
│  • AI-only opponents        │  • Human + AI participants        │
└─────────────────────────────┴───────────────────────────────────┘
                              │
                    ┌─────────┴─────────┐
                    │  SHARED SERVICES  │
                    │  • auction-service.ts (core logic)   │
                    │  • room-service.ts (room mgmt)       │
                    │  • db/schema.ts (data model)         │
                    └─────────────────────┘
```

**Key Principle:** Single-player code paths remain completely untouched. Multiplayer introduces parallel API routes (`/api/multiplayer/*`) and real-time Socket.IO layer. Shared business logic in `auction-service.ts` is used by both.

---

## 4. System Architecture Overview

### 4.1 High-Level Architecture

```
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│   CLIENTS        │     │   SOCKET.IO      │     │   POSTGRESQL     │
│  (React +        │◄───►│   SERVER         │◄───►│   (Neon)         │
│   use-room-      │     │  (Standalone     │     │  Source of Truth │
│   socket hook)   │     │   Node.js)       │     │                  │
└──────────────────┘     └────────┬─────────┘     └──────────────────┘
                                  │
                    ┌─────────────┼─────────────┐
                    ▼             ▼             ▼
             ┌──────────┐  ┌──────────┐  ┌──────────┐
             │ Room A   │  │ Room B   │  │ Room N   │
             │ Engine   │  │ Engine   │  │ Engine   │
             │ Instance │  │ Instance │  │ Instance │
             └──────────┘  └──────────┘  └──────────┘
                    │             │             │
                    └─────────────┼─────────────┘
                                  ▼
                         ┌──────────────────┐
                         │  REST API        │
                         │  (Next.js        │
                         │   App Router)    │
                         │  Fallback /      │
                         │  Observer Path   │
                         └──────────────────┘
```

### 4.2 Component Responsibilities

| Layer | Component | Responsibility |
|-------|-----------|----------------|
| **Transport** | Socket.IO Server | Real-time bidirectional communication, presence, room channels |
| **Transport** | REST API (Next.js) | Fallback for bid/pass, observer polling, webhook callbacks |
| **State** | AuctionEngine (per-room) | In-memory auction state machine, timer management, bid arbitration |
| **State** | PostgreSQL | Persistent source of truth, audit trail, crash recovery |
| **Business Logic** | AuctionService | Pure auction rules, validation, AI decisions (shared) |
| **Business Logic** | RoomService | Room lifecycle, participant management, settings |
| **Client** | use-room-socket | Connection management, reconnection, optimistic UI, typed events |

### 4.3 Data Flow Patterns

#### 4.3.1 Bid Flow (Happy Path)

```
Client                    Socket Server              AuctionEngine          PostgreSQL
  │                          │                          │                      │
  ├─ bid:{amount, idempotencyKey}────────────────────►│                      │
  │                          │                          │                      │
  │                          │                  [Validate: purse, increment,  │
  │                          │                   turn, player status]          │
  │                          │                          │                      │
  │                          │◄── bid_ack:{success,    │                      │
  │                          │      newBid, timer}────┤                      │
  │                          │                          │                      │
  │                          │                          ├─ INSERT auction_bids│
  │                          │                          │  (async, fire-and-  │
  │                          │                          │   forget w/ retry)  │
  │                          │                          │                      │
  │                          │◄── broadcast: bid_update─┤                      │
  │                          │      {player, bid,       │                      │
  │                          │       franchise, timer}  │                      │
  │                          │                          │                      │
  └── UI updates optimistically, confirms on ack ◄──────┘                      │
```

#### 4.3.2 Reconnection Flow

```
Client                    Socket Server              AuctionEngine          PostgreSQL
  │                          │                          │                      │
  ├─ connect (token)────────►│                          │                      │
  │                          ├─ auth + room join───────►│                      │
  │                          │                          │                      │
  │                          │◄── snapshot (full state)─┤                      │
  │                          │      (from Engine + DB)  │                      │
  │                          │                          │                      │
  │◄── snapshot ─────────────┤                          │                      │
  │                          │                          │                      │
  │      [Client hydrates    │                          │                      │
  │       state, resumes    │                          │                      │
  │       timers]           │                          │                      │
  │                          │                          │                      │
```

---

## 5. Critical Design Decisions

### 5.1 Decision: Per-Room AuctionEngine Instances (Not Singleton)

**Status:** ✅ DECIDED

**Context:** Phase 0 audit found `AuctionEngineManager` as a global singleton with in-memory state. This doesn't work across multiple rooms or serverless instances.

**Decision:** Create `Map<string, AuctionEngine>` keyed by `roomId`. Each room gets isolated engine instance.

**Consequences:**
- ✅ Horizontal scaling: multiple Socket.IO workers can own different rooms
- ✅ No cross-room state leakage
- ✅ Clean shutdown per room
- ⚠️ Requires sticky sessions or room routing in load-balanced setup
- ⚠️ Engine state must be reconstructible from DB (implemented via `mergeDbSnapshot`)

### 5.2 Decision: PostgreSQL as Single Source of Truth

**Status:** ✅ DECIDED

**Context:** Phase 0 audit identified in-memory state drift risk.

**Decision:** All authoritative state lives in PostgreSQL. In-memory engine is a **cache/projection** for low-latency operations. Every state mutation writes to DB (async with retry). On engine restart/reconciliation, `mergeDbSnapshot` rebuilds from DB.

**Consequences:**
- ✅ Crash recovery: engine rebuilds from DB
- ✅ Audit trail: every bid, pass, action logged
- ✅ Observer/REST path reads consistent state
- ⚠️ Write latency added to critical path (mitigated: fire-and-forget with reconciliation)
- ⚠️ Must handle DB unavailability gracefully (circuit breaker)

### 5.3 Decision: Optimistic Locking for Bid Arbitration

**Status:** ✅ DECIDED

**Context:** Concurrent bids from multiple participants on same player.

**Decision:** 
- Client sends `idempotencyKey` (UUID) with every bid
- Server validates: `currentPlayerId`, `bidIncrement`, `purse`, `turn`
- Uses `FOR UPDATE` row lock on `auction_sessions` + `auction_franchise_states`
- First valid bid wins; others rejected with `BID_REJECTED` + reason
- Idempotency key prevents duplicate processing on retry

**Consequences:**
- ✅ No lost updates, clear rejection reasons
- ✅ Client can retry safely with same idempotency key
- ⚠️ Slight contention on hot rows (mitigated: short transactions, indexes)

### 5.4 Decision: Two-Tier Bid Increment (Hardcoded Rule)

**Status:** ✅ DECIDED

**Context:** Phase 0 audit found conflict: `rooms.bid_increment` setting vs hardcoded rule in auction-service.

**Decision:** **Remove `rooms.bid_increment` column.** Enforce IPL-standard two-tier increment in code:
- Below ₹1 Cr: ₹10 Lakh increments
- ₹1 Cr and above: ₹25 Lakh increments

**Consequences:**
- ✅ Eliminates configuration drift
- ✅ Matches real IPL rules
- ✅ Simpler validation logic
- ⚠️ Migration needed to drop column (Phase 2)

### 5.5 Decision: Host Authority Model

**Status:** ✅ DECIDED

**Context:** Need single source of truth for auction control actions.

**Decision:** 
- Room creator = Host (immutable for auction duration)
- Host actions: `start`, `pause`, `resume`, `force_next`, `end_auction`, `kick_participant`
- All host actions validated server-side (Socket + REST)
- Host disconnect → auction pauses automatically, host can reclaim on reconnect

**Consequences:**
- ✅ Clear authority, no distributed consensus needed
- ✅ Simple implementation
- ⚠️ Host disconnect pauses auction (by design)

### 5.6 Decision: 30-Second Disconnection Grace Period

**Status:** ✅ DECIDED

**Context:** Handle network instability without disrupting auction.

**Decision:**
- On disconnect: mark participant `isOnline=false`, start 30s timer
- During grace: engine skips their turn (auto-pass), preserves franchise state
- On reconnect within 30s: hydrate full snapshot, resume participation
- After 30s: mark `disconnected`, AI takes over franchise (if enabled), or franchise frozen
- Host disconnect: auction pauses immediately, 60s grace for host reclaim

**Consequences:**
- ✅ Handles transient network issues
- ✅ Auction continues without stuck turns
- ⚠️ AI takeover may bid differently than human would

### 5.7 Decision: Soft Leave (No Cascade Delete)

**Status:** ✅ DECIDED (Addresses CRITICAL Phase 0 Finding)

**Context:** `leaveRoom()` cascade deletes participants → deletes `auction_franchise_states` + `auction_bids` mid-auction.

**Decision:** 
- **Remove `ON DELETE CASCADE` from `participants` → `auction_franchise_states` and `auction_bids`**
- `leaveRoom()` during auction: set `participant.status = 'LEFT'`, preserve all data
- `leaveRoom()` pre-auction: allow hard delete (no auction data exists)
- Add `participant.left_at` timestamp, `participant.left_reason` enum

**Consequences:**
- ✅ Preserves auction integrity, bid history, franchise state
- ✅ Allows post-auction analysis
- ⚠️ Schema migration required (Phase 2)

### 5.8 Decision: Compact Bid Deltas (Already Implemented)

**Status:** ✅ CONFIRMED (Existing in auction-service.ts)

**Context:** Phase 0 audit noted "Full 300-player payload broadcast on every bid" as HIGH risk.

**Finding:** Code already implements compact bid deltas in `auction-service.ts` (`getBidDelta` function). Only changed fields broadcast.

**Decision:** Continue using compact deltas. Broadcast: `{ playerId, bid, franchiseId, timer, hammerStage }` — not full state.

---

## 6. API & Socket Contract Summary

### 6.1 REST Endpoints (New: `/api/multiplayer/*`)

| Method | Endpoint | Auth | Description |
|--------|----------|------|-------------|
| POST | `/api/multiplayer/rooms/:code/join` | Token | Join room as participant |
| POST | `/api/multiplayer/rooms/:code/leave` | Token | Leave room (soft) |
| GET | `/api/multiplayer/rooms/:code/state` | Token | Full auction state (observer fallback) |
| POST | `/api/multiplayer/rooms/:code/bid` | Token | Place bid (idempotent) |
| POST | `/api/multiplayer/rooms/:code/pass` | Token | Pass on current player |
| POST | `/api/multiplayer/rooms/:code/host/start` | Host | Start auction |
| POST | `/api/multiplayer/rooms/:code/host/pause` | Host | Pause auction |
| POST | `/api/multiplayer/rooms/:code/host/resume` | Host | Resume auction |
| POST | `/api/multiplayer/rooms/:code/host/force-next` | Host | Force next player |
| POST | `/api/multiplayer/rooms/:code/host/end` | Host | End auction |
| GET | `/api/multiplayer/rooms/:code/spectate` | Token | Observer read-only stream (SSE) |

### 6.2 Socket.IO Events (Client ↔ Server)

**Client → Server:**
| Event | Payload | Ack Response |
|-------|---------|--------------|
| `room:join` | `{ roomCode, participantId }` | `{ success, state?, error? }` |
| `room:leave` | `{ roomCode }` | `{ success }` |
| `auction:bid` | `{ amount, idempotencyKey }` | `{ success, newBid?, timer?, error? }` |
| `auction:pass` | `{ idempotencyKey }` | `{ success, error? }` |
| `auction:host:start` | `{}` | `{ success, error? }` |
| `auction:host:pause` | `{}` | `{ success, error? }` |
| `auction:host:resume` | `{}` | `{ success, error? }` |
| `auction:host:force-next` | `{}` | `{ success, error? }` |
| `auction:host:end` | `{}` | `{ success, error? }` |

**Server → Client:**
| Event | Payload |
|-------|---------|
| `room:state` | `AuctionStateSnapshot` (full hydrate) |
| `room:participant_joined` | `{ participant, franchise }` |
| `room:participant_left` | `{ participantId, franchiseId }` |
| `room:participant_reconnected` | `{ participantId }` |
| `auction:bid_update` | `{ playerId, bid, franchiseId, timer, hammerStage, nextValidBid }` |
| `auction:player_sold` | `{ playerId, price, franchiseId, nextPlayerId? }` |
| `auction:player_unsold` | `{ playerId, nextPlayerId? }` |
| `auction:timer_tick` | `{ remainingSeconds, hammerStage }` |
| `auction:paused` | `{ reason, pausedBy }` |
| `auction:resumed` | `{ resumedBy }` |
| `auction:set_completed` | `CompletedSetSummary` |
| `auction:completed` | `{ finalStandings }` |
| `error` | `{ code, message, recoverable }` |

---

## 7. Scaling Strategy

### 7.1 Horizontal Scaling (Socket.IO)

```
                    ┌─────────────┐
                    │  Load       │
                    │  Balancer   │
                    └──────┬──────┘
                           │
          ┌────────────────┼────────────────┐
          ▼                ▼                ▼
    ┌───────────┐    ┌───────────┐    ┌───────────┐
    │ Worker 1  │    │ Worker 2  │    │ Worker N  │
    │ Rooms A-C │    │ Rooms D-F │    │ Rooms ... │
    └───────────┘    └───────────┘    └───────────┘
          │                │                │
          └────────────────┼────────────────┘
                           ▼
                    ┌─────────────┐
                    │  PostgreSQL │
                    │  (Neon)     │
                    └─────────────┘
```

**Sticky Sessions Required:** Socket.IO requires sticky sessions (by `roomId`) so all connections for a room go to same worker. Implement via:
- **Option A:** Redis adapter + sticky sessions (recommended for production)
- **Option B:** Single Socket.IO server (simpler, handles 100+ rooms)

### 7.2 Database Connection Pooling

- Neon handles pooling automatically
- Use `pooling: true` in Drizzle config
- Max 20 connections per worker

### 7.3 Caching Strategy

| Data | Cache | TTL | Invalidation |
|------|-------|-----|--------------|
| Room metadata | In-memory (per worker) | 30s | On settings change |
| Player catalog | In-memory (shared) | 1h | On deploy |
| Auction state | **Never cache** | — | Source of truth = DB + Engine |

---

## 8. Migration Strategy (Phase 1 → Phase 2)

| Item | Phase 1 | Phase 2 |
|------|---------|---------|
| `rooms.bid_increment` column | Keep (unused) | Drop via migration |
| `participants` cascade deletes | Disable in code | Drop FK cascade via migration |
| `participant.status` enum | Add `LEFT`, `DISCONNECTED` | Add migration |
| `participant.left_at`, `left_reason` | Add columns | Add migration |
| AuctionEngine per-room | In-memory Map | Redis-backed for multi-worker |
| REST fallback | Basic implementation | Full feature parity |

---

## 9. Risk Register & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Engine state drift | Medium | High | `mergeDbSnapshot` on every reconnect + periodic reconciliation (30s) |
| Bid race conditions | High | High | FOR UPDATE row locks + idempotency keys + server arbitration |
| Host disconnect mid-auction | Medium | High | Auto-pause + 60s grace + host reclaim protocol |
| Socket.IO worker crash | Low | High | Engine rebuilds from DB; clients reconnect to new worker |
| DB write contention | Medium | Medium | Short transactions, proper indexes, async writes for non-critical |
| Timer drift across clients | Medium | Medium | Server-authoritative timer; clients sync on `timer_tick` |
| AI takeover behavior | Medium | Low | Configurable AI difficulty; franchise frozen option |

---

## 10. Approval Checklist

- [ ] Architecture decisions reviewed by team
- [ ] Database blueprint approved (see `PHASE_1_DATABASE_BLUEPRINT.md`)
- [ ] Realtime design approved (see `PHASE_1_REALTIME_DESIGN.md`)
- [ ] Auction lifecycle approved (see `PHASE_1_AUCTION_LIFECYCLE.md`)
- [ ] Security & recovery approved (see `PHASE_1_SECURITY_RECOVERY.md`)
- [ ] Phase 2 migration plan acknowledged

---

**Document Owner:** Backend Architecture Team  
**Next Review:** Phase 1 Implementation Kickoff