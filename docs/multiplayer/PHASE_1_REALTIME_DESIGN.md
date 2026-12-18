# Phase 1 Realtime Design

**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Draft for Review

---

## 1. Overview

This document defines the realtime architecture for Phase 1 multiplayer auctions using Socket.IO. The design follows a **hybrid approach**: PostgreSQL as source of truth, persistent Socket.IO connections for real-time updates, REST API as fallback/observer path.

**Key Requirements:**
- Sub-200ms bid acknowledgment (p99)
- Support 100+ concurrent rooms, 10 participants each
- Graceful reconnection with state hydration (< 2s)
- Horizontal scaling via sticky sessions
- Single-player mode completely unaffected

---

## 2. Socket.IO Server Architecture

### 2.1 Server Topology

```
┌─────────────────────────────────────────────────────────────────┐
                        LOAD BALANCER
                    (Sticky by roomId / socket.id)
└─────────────────────────────────────────────────────────────────┘
                                    │
        ┌───────────────────────────┼───────────────────────────┐
        ▼                           ▼                           ▼
┌───────────────┐           ┌───────────────┐           ┌───────────────┐
│  Worker 1     │           │  Worker 2     │           │  Worker N     │
│  (Node.js)    │           │  (Node.js)    │           │  (Node.js)    │
├───────────────┤           ├───────────────┤           ├───────────────┤
│ Socket.IO     │           │ Socket.IO     │           │ Socket.IO     │
│ Server        │           │ Server        │           │ Server        │
├───────────────┤           ├───────────────┤           ├───────────────┤
│ Room Map:     │           │ Room Map:     │           │ Room Map:     │
│ Room A, B, C  │           │ Room D, E, F  │           │ Room ...      │
│ AuctionEngine │           │ AuctionEngine │           │ AuctionEngine │
│ Instances     │           │ Instances     │           │ Instances     │
└───────┬───────┘           └───────┬───────┘           └───────┬───────┘
        │                           │                           │
        └───────────────────────────┼───────────────────────────┘
                                    ▼
                         ┌─────────────────────┐
                         │  PostgreSQL (Neon)  │
                         │  Source of Truth    │
                         └─────────────────────┘
```

### 2.2 Per-Worker Room Ownership

Each worker owns a **disjoint set of rooms**. Room assignment via consistent hashing on `roomId`:

```typescript
// Server startup: assign rooms to this worker
function getWorkerForRoom(roomId: string, workerCount: number): number {
  // Simple hash for assignment
  let hash = 0;
  for (let i = 0; i < roomId.length; i++) {
    hash = ((hash << 5) - hash) + roomId.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) % workerCount;
}
```

**Sticky Session Strategy:**
- **Option A (Recommended):** Redis Adapter + `socket.io-sticky-session` 
- **Option B (Simpler):** Single Socket.IO process (handles 100+ rooms easily)
- **Option C:** HAProxy/NGINX sticky by `roomId` in query param

---

## 3. Namespace & Room Channel Design

### 3.1 Socket.IO Namespaces

| Namespace | Path | Purpose | Auth Required |
|-----------|------|---------|---------------|
| `/auction` | Primary | All auction realtime events | Yes (JWT) |
| `/spectate` | Observers | Read-only auction stream | Yes (JWT) |

### 3.2 Room Channels (Within Namespace)

```
Socket Connection (namespace: /auction)
│
├─ Room Channel: `room:{roomId}`          ← All participants + host
│   ├─ Events: bid_update, player_sold, timer_tick, paused, resumed
│   ├─ Host-only: force_next, end_auction
│   └─ System: participant_joined, participant_left, reconnected
│
├─ Private Channel: `participant:{participantId}`  ← Per-participant
│   ├─ Events: your_turn, bid_ack, bid_rejected, error
│   └─ Host-only: host_actions_allowed
│
└─ Spectator Channel: `spectate:{roomId}`  ← Read-only observers
    └─ Events: (mirror of room channel, no ack)
```

### 3.3 Channel Subscription Logic

```typescript
// On authenticated connection
socket.on('connection', async (socket) => {
  const { roomCode, role } = socket.handshake.auth; // role: 'participant' | 'spectator'
  
  const room = await getRoomByCode(roomCode);
  if (!room) return socket.disconnect();
  
  // Join room channel (all participants)
  socket.join(`room:${room.id}`);
  
  if (role === 'participant') {
    const participant = await getParticipant(socket.userId, room.id);
    // Join private channel
    socket.join(`participant:${participant.id}`);
    // Track presence
    await presenceTracker.join(participant.id, socket.id);
  } else if (role === 'spectator') {
    // Join spectator channel
    socket.join(`spectate:${room.id}`);
    await spectatorTracker.join(socket.userId, room.id, socket.id);
  }
  
  // Send initial state
  const snapshot = await getAuctionSnapshot(room.id);
  socket.emit('room:state', snapshot);
});
```

---

## 4. Event Contracts (TypeScript)

### 4.1 Client → Server Events

```typescript
// src/lib/realtime/events.ts - ClientToServerEvents

interface ClientToServerEvents {
  // Room lifecycle
  'room:join': (payload: { roomCode: string; participantId?: string }, ack: Ack<RoomJoinAck>) => void;
  'room:leave': (payload: { roomCode: string }, ack: Ack<BaseAck>) => void;
  'room:ready': (payload: { roomCode: string }, ack: Ack<BaseAck>) => void;
  
  // Auction actions (participant)
  'auction:bid': (payload: BidPayload, ack: Ack<BidAck>) => void;
  'auction:pass': (payload: PassPayload, ack: Ack<BaseAck>) => void;
  
  // Auction actions (host only)
  'auction:host:start': (payload: {}, ack: Ack<HostActionAck>) => void;
  'auction:host:pause': (payload: { reason?: string }, ack: Ack<HostActionAck>) => void;
  'auction:host:resume': (payload: {}, ack: Ack<HostActionAck>) => void;
  'auction:host:force-next': (payload: {}, ack: Ack<HostActionAck>) => void;
  'auction:host:end': (payload: {}, ack: Ack<HostActionAck>) => void;
  'auction:host:kick': (payload: { participantId: string }, ack: Ack<HostActionAck>) => void;
  
  // Presence
  'presence:heartbeat': (payload: { timestamp: string }) => void;
  'presence:reconnect': (payload: ReconnectPayload, ack: Ack<ReconnectAck>) => void;
}

// Payload Types
interface BidPayload {
  amount: number;              // In paise (₹1 = 100 paise)
  idempotencyKey: string;      // UUID v4, client-generated
  playerId?: string;           // Optional: validates current player
}

interface PassPayload {
  idempotencyKey: string;
}

interface ReconnectPayload {
  token: string;               // Reconnection token from join
  participantId: string;
  clientStateVersion: number;  // For delta sync optimization
}
```

### 4.2 Server → Client Events

```typescript
// src/lib/realtime/events.ts - ServerToClientEvents

interface ServerToClientEvents {
  // Room state
  'room:state': (payload: AuctionStateSnapshot) => void;
  'room:participant_joined': (payload: ParticipantJoinedPayload) => void;
  'room:participant_left': (payload: ParticipantLeftPayload) => void;
  'room:participant_reconnected': (payload: { participantId: string; franchiseId: string }) => void;
  'room:participant_disconnected': (payload: { participantId: string; gracePeriodEndsAt: string }) => void;
  'room:settings_updated': (payload: RoomSettings) => void;
  'room:host_changed': (payload: { newHostParticipantId: string }) => void;
  
  // Auction events (compact deltas)
  'auction:bid_update': (payload: BidUpdatePayload) => void;
  'auction:bid_rejected': (payload: BidRejectedPayload) => void;
  'auction:player_sold': (payload: PlayerSoldPayload) => void;
  'auction:player_unsold': (payload: PlayerUnsoldPayload) => void;
  'auction:timer_tick': (payload: TimerTickPayload) => void;
  'auction:hammer_stage': (payload: HammerStagePayload) => void;
  'auction:paused': (payload: PausedPayload) => void;
  'auction:resumed': (payload: ResumedPayload) => void;
  'auction:set_completed': (payload: CompletedSetSummary) => void;
  'auction:next_set': (payload: NextSetSummary) => void;
  'auction:completed': (payload: AuctionCompletedPayload) => void;
  
  // Turn management
  'auction:your_turn': (payload: YourTurnPayload) => void;
  'auction:turn_skipped': (payload: { participantId: string; reason: 'DISCONNECTED' | 'TIMEOUT' }) => void;
  
  // Errors
  'error': (payload: ErrorPayload) => void;
  'warning': (payload: WarningPayload) => void;
}

// Key Payload Types (Compact - No Full State)
interface BidUpdatePayload {
  playerId: string;
  bid: number;                 // New highest bid (paise)
  franchiseId: string;         // Winning franchise
  franchiseShortName: string;  // For display
  participantId: string;       // Bidder
  isAi: boolean;
  timer: {                     // Timer snapshot
    remainingSeconds: number;
    hammerStage: 0 | 1 | 2 | 3;
    expiresAt: string;
  };
  nextValidBid: number;        // Minimum next bid (paise)
  bidOrder: number;            // Sequence in this lot
}

interface PlayerSoldPayload {
  playerId: string;
  playerName: string;
  price: number;
  franchiseId: string;
  franchiseShortName: string;
  nextPlayerId?: string;       // Null if set/auction complete
  nextPlayerName?: string;
  setCompleted: boolean;
  auctionCompleted: boolean;
}

interface TimerTickPayload {
  remainingSeconds: number;
  hammerStage: 0 | 1 | 2 | 3;
  status: LiveAuctionStatus;   // ACTIVE, PAUSED, SOLD, UNSOLD, SET_COMPLETED, COMPLETED
  expiresAt: string;           // ISO timestamp
}
```

### 4.3 Acknowledgment Types

```typescript
// All acks follow this pattern
interface BaseAck {
  success: boolean;
  error?: { code: string; message: string; recoverable: boolean };
}

interface RoomJoinAck extends BaseAck {
  state?: AuctionStateSnapshot;  // Full state on successful join
  participantId?: string;
  franchiseId?: string;
}

interface BidAck extends BaseAck {
  newBid?: number;               // Confirmed bid amount
  timer?: TimerTickPayload;      // Updated timer
  hammerStage?: 0 | 1 | 2 | 3;
}

interface HostActionAck extends BaseAck {
  // No additional data needed
}

interface ReconnectAck extends BaseAck {
  state?: AuctionStateSnapshot;  // Full state if version mismatch
  delta?: AuctionStateDelta;     // Compact delta if version matches
}
```

---

## 5. AuctionEngine Implementation (Per-Room)

### 5.1 Engine Class Structure

```typescript
// src/lib/realtime/auction-engine.ts

class AuctionEngine {
  private roomId: string;
  private sessionId: string;
  private state: AuctionStateSnapshot;
  private timer: NodeJS.Timeout | null;
  private aiTimer: NodeJS.Timeout | null;
  private lockChain: Promise<void>;  // Serialization for concurrent actions
  private db: Database;              // Drizzle instance
  private io: Server;                // Socket.IO server instance
  
  // Persistence
  private persistenceInterval: NodeJS.Timeout;
  private readonly PERSISTENCE_INTERVAL_MS = 5000;
  
  constructor(roomId: string, sessionId: string, initialState: AuctionStateSnapshot, deps: EngineDeps) {
    this.roomId = roomId;
    this.sessionId = sessionId;
    this.state = initialState;
    this.db = deps.db;
    this.io = deps.io;
    this.lockChain = Promise.resolve();
    this.startPersistence();
  }
  
  // === Core Auction Actions (Serialized via lockChain) ===
  
  async placeBid(participantId: string, amount: number, idempotencyKey: string): Promise<BidResult> {
    return this.lockChain = this.lockChain.then(async () => {
      // 1. Validate: current player, turn, increment, purse
      // 2. Check idempotency key (deduplication)
      // 3. Acquire DB locks: FOR UPDATE on session + franchise
      // 4. Persist bid to auction_bids
      // 5. Update in-memory state
      // 6. Broadcast compact delta
      // 7. Reset/advance timer
      // 8. Schedule AI if next
      // 9. Return result
    });
  }
  
  async pass(participantId: string, idempotencyKey: string): Promise<PassResult> {
    return this.lockChain = this.lockChain.then(async () => {
      // Similar flow: validate, persist, broadcast, advance
    });
  }
  
  // === Host Actions ===
  
  async hostStart(participantId: string): Promise<void> { /* validate host, start */ }
  async hostPause(participantId: string, reason: string): Promise<void> { /* pause timer, broadcast */ }
  async hostResume(participantId: string): Promise<void> { /* resume timer, broadcast */ }
  async hostForceNext(participantId: string): Promise<void> { /* force resolve current lot */ }
  async hostEnd(participantId: string): Promise<void> { /* finalize, persist, cleanup */ }
  
  // === Timer Management ===
  
  private startTimer(durationSeconds: number): void {
    // Server-authoritative timer
    // Broadcasts timer_tick every second
    // Handles hammer stages (1, 2, 3) at 5s, 2.5s, 1s
  }
  
  private onTimerExpiry(): void {
    // Determine outcome: SOLD to highest bidder, or UNSOLD
    // Broadcast result, advance to next player
  }
  
  // === State Persistence ===
  
  private startPersistence(): void {
    this.persistenceInterval = setInterval(async () => {
      await this.persistEngineState();
    }, this.PERSISTENCE_INTERVAL_MS);
  }
  
  private async persistEngineState(): Promise<void> {
    // Upsert into auction_engine_state table
    // Includes: timer, AI state, hammer state, full engine state JSON
  }
  
  // === Reconciliation ===
  
  async mergeDbSnapshot(): Promise<void> {
    // Called on engine restart / worker handoff
    // Rebuilds state from: auction_sessions, auction_franchise_states, 
    // auction_players, auction_bids, auction_activity_log
    // Validates state_version consistency
  }
  
  // === Cleanup ===
  
  destroy(): void {
    clearInterval(this.timer);
    clearInterval(this.aiTimer);
    clearInterval(this.persistenceInterval);
    // Remove from global room map
  }
}
```

### 5.2 Engine Lifecycle & Global Manager

```typescript
// src/lib/realtime/auction-engine-manager.ts

class AuctionEngineManager {
  private engines: Map<string, AuctionEngine> = new Map();
  private db: Database;
  private io: Server;
  
  async getOrCreateEngine(roomId: string): Promise<AuctionEngine> {
    let engine = this.engines.get(roomId);
    if (engine) return engine;
    
    // Load session from DB
    const session = await this.db.query.auctionSessions.findFirst({
      where: eq(auctionSessions.roomId, roomId),
      with: { /* franchises, players, bids, activity */ }
    });
    
    if (!session) throw new Error('No active session for room');
    
    // Build initial state from DB
    const initialState = await this.buildStateFromSession(session);
    
    // Reconcile with persisted engine state if exists
    const persisted = await this.db.query.auctionEngineState.findFirst({
      where: eq(auctionEngineState.sessionId, session.id)
    });
    
    if (persisted) {
      initialState.mergePersistedState(persisted);
    }
    
    engine = new AuctionEngine(roomId, session.id, initialState, { db: this.db, io: this.io });
    this.engines.set(roomId, engine);
    
    // Cleanup when session ends
    engine.on('completed', () => this.engines.delete(roomId));
    
    return engine;
  }
  
  async removeEngine(roomId: string): Promise<void> {
    const engine = this.engines.get(roomId);
    if (engine) {
      engine.destroy();
      this.engines.delete(roomId);
    }
  }
  
  // For horizontal scaling: claim room ownership
  async claimRoom(roomId: string, workerId: string): Promise<boolean> {
    // Use advisory lock or DB-based lease
    const result = await this.db.execute(sql`
      SELECT pg_try_advisory_xact_lock(hashtext(${roomId}))
    `);
    return result[0].pg_try_advisory_xact_lock;
  }
}

export const auctionEngineManager = new AuctionEngineManager();
```

---

## 6. Presence & Reconnection System

### 6.1 Multi-Tab Presence Tracking

```typescript
// src/lib/realtime/presence-tracker.ts

class PresenceTracker {
  private participantSockets: Map<string, Set<string>> = new Map(); // participantId -> Set<socketId>
  private socketToParticipant: Map<string, string> = new Map();     // socketId -> participantId
  private heartbeats: Map<string, NodeJS.Timeout> = new Map();      // participantId -> timeout
  
  async join(participantId: string, socketId: string): Promise<void> {
    // Track socket
    this.socketToParticipant.set(socketId, participantId);
    
    // Add to participant's socket set
    const sockets = this.participantSockets.get(participantId) || new Set();
    sockets.add(socketId);
    this.participantSockets.set(participantId, sockets);
    
    // Update DB: is_online = true, last_heartbeat = now, socket_id = socketId
    await this.db.update(participants)
      .set({ 
        isOnline: true, 
        lastHeartbeat: new Date(), 
        socketId 
      })
      .where(eq(participants.id, participantId));
    
    // Broadcast presence
    this.io.to(`room:${roomId}`).emit('room:participant_reconnected', {
      participantId,
      franchiseId: await this.getFranchiseId(participantId)
    });
    
    // Clear any existing disconnect timer
    this.clearDisconnectTimer(participantId);
  }
  
  async leave(socketId: string, isDisconnect: boolean = false): Promise<void> {
    const participantId = this.socketToParticipant.get(socketId);
    if (!participantId) return;
    
    // Remove socket from participant's set
    const sockets = this.participantSockets.get(participantId);
    sockets?.delete(socketId);
    this.socketToParticipant.delete(socketId);
    
    if (sockets && sockets.size === 0) {
      // Last tab closed - start grace period
      if (isDisconnect) {
        this.startDisconnectGracePeriod(participantId);
      } else {
        // Explicit leave - handle per auction state
        await this.handleExplicitLeave(participantId);
      }
    }
    
    // Clear heartbeat
    this.clearHeartbeat(socketId);
  }
  
  private startDisconnectGracePeriod(participantId: string): Promise<void> {
    // 30 seconds for participants, 60 for host
    const gracePeriodMs = await this.getGracePeriod(participantId);
    
    // Update DB: status = DISCONNECTED, grace period deadline
    await this.db.update(participants)
      .set({ 
        statusV2: 'DISCONNECTED',
        lastHeartbeat: new Date()
      })
      .where(eq(participants.id, participantId));
    
    // Broadcast to room
    this.io.to(`room:${roomId}`).emit('room:participant_disconnected', {
      participantId,
      gracePeriodEndsAt: new Date(Date.now() + gracePeriodMs).toISOString()
    });
    
    // Start timer
    const timeout = setTimeout(async () => {
      await this.handleGracePeriodExpiry(participantId);
    }, gracePeriodMs);
    
    this.heartbeats.set(participantId, timeout);
  }
  
  private async handleGracePeriodExpiry(participantId: string): Promise<void> {
    // Mark as AI_TAKEOVER or LEFT
    const session = await this.getActiveSession(participantId);
    const isHost = await this.isHost(participantId);
    
    if (isHost) {
      // Host disconnect: pause auction
      await this.engineManager.getEngine(session.roomId).then(e => e.hostPause(participantId, 'HOST_DISCONNECTED'));
    } else {
      // Participant: AI takes over
      await this.db.update(auctionFranchiseStates)
        .set({ 
          isOnline: false, 
          aiTakeoverAt: new Date() 
        })
        .where(eq(auctionFranchiseStates.participantId, participantId));
      
      await this.db.update(participants)
        .set({ statusV2: 'AI_TAKEOVER' })
        .where(eq(participants.id, participantId));
    }
    
    this.heartbeats.delete(participantId);
  }
  
  async reconnect(participantId: string, token: string, socketId: string): Promise<ReconnectResult> {
    // Validate token
    const valid = await this.validateReconnectionToken(participantId, token);
    if (!valid) return { success: false, error: 'INVALID_TOKEN' };
    
    // Cancel grace period timer
    this.clearDisconnectTimer(participantId);
    
    // Re-join presence
    await this.join(participantId, socketId);
    
    // Get engine and sync state
    const engine = await this.engineManager.getEngine(roomId);
    const snapshot = engine.getState();
    
    // If client has recent version, send delta
    // Otherwise send full snapshot
    
    return { success: true, snapshot };
  }
}
```

### 6.2 Reconnection Token Flow

```
┌─────────────┐     JOIN ROOM      ┌─────────────┐
│   Client    │ ─────────────────► │   Server    │
└─────────────┘                    └──────┬──────┘
                                          │
                              Generate token (crypto.randomBytes(32))
                              Store hash in reconnection_tokens
                              Set expires_at = NOW + 30s + 5min buffer
                                          │
                              ◄──────────── Return token to client
┌─────────────┐     RECONNECT      ┌──────┴──────┐
│   Client    │ ◄────────────────── │   Server    │
│  (stores    │                     └─────────────┘
│   token)    │
└─────────────┘

On Reconnect:
┌─────────────┐  reconnect(token)  ┌─────────────┐
│   Client    │ ─────────────────► │   Server    │
└─────────────┘                    └──────┬──────┘
                                          │
                              Verify token hash matches
                              Check expires_at > NOW
                              Mark used_at = NOW
                                          │
                              ◄──────────── Full snapshot / delta
```

---

## 7. Bid Processing Pipeline

### 7.1 Complete Bid Flow (with Timing)

```
TIME →
────────────────────────────────────────────────────────────────────►

Client                          Socket Server                    AuctionEngine                    PostgreSQL
  │                                │                                │                               │
  │ 1. bid{amount, idempotencyKey}│                                │                               │
  ├───────────────────────────────►│                                │                               │
  │                                │ 2. route to room's engine      │                               │
  │                                ├──────────────────────────────►│                               │
  │                                │                                │ 3. lockChain.serialize()      │
  │                                │                                │    (wait for prior actions)   │
  │                                │                                │                               │
  │                                │                                │ 4. Validate:                  │
  │                                │                                │    - current player match     │
  │                                │                                │    - bid increment (2-tier)   │
  │                                │                                │    - purse sufficient         │
  │                                │                                │    - participant's turn       │
  │                                │                                │    - player status = UPCOMING │
  │                                │                                │                               │
  │                                │                                │ 5. DB Transaction:            │
  │                                │                                │    BEGIN                      │
  │                                │                                │    SELECT ... FOR UPDATE      │
  │                                │                                │      auction_sessions       │
  │                                │                                │      auction_franchise_states │
  │                                │                                │    INSERT auction_bids        │
  │                                │                                │      (idempotency_key UNIQUE) │
  │                                │                                │    UPDATE franchise_state     │
  │                                │                                │      purse, spent, slots      │
  │                                │                                │    INSERT activity_log        │
  │                                │                                │    COMMIT                   │
  │                                │                                │                               │
  │                                │                                │ 6. Update in-memory state     │
  │                                │                                │    currentBid, leadingFran,   │
  │                                │                                │    timer reset, hammerStage=0 │
  │                                │                                │                               │
  │                                │ 7. bid_ack{success, newBid,   │                               │
  │                                │    timer, hammerStage}        │                               │
  │                                ◄──────────────────────────────┤                               │
  │                                │                                │                               │
  │ 8. bid_ack (UI confirms)       │                                │                               │
  ◄────────────────────────────────┤                                │                               │
  │                                │                                │                               │
  │                                │ 9. Broadcast to room:          │                               │
  │                                │    auction:bid_update{         │                               │
  │                                │      playerId, bid,            │                               │
  │                                │      franchiseId, timer,       │                               │
  │                                │      nextValidBid, bidOrder}   │                               │
  │                                ├──────────────────────────────►│ (all clients in room)         │
  │                                │                                │                               │
  │                                │                                │ 10. Async: persist engine     │
  │                                │                                │     state (every 5s)          │
  │                                │                                │                               │
```

**Target Latency Budget:**
| Step | Operation | Target |
|------|-----------|--------|
| 1-2 | Network + routing | < 50ms |
| 3 | Lock wait | < 10ms (p99) |
| 4 | Validation | < 5ms |
| 5 | DB Transaction | < 50ms (p99) |
| 6 | State update | < 2ms |
| 7-8 | Ack round-trip | < 30ms |
| 9 | Broadcast | < 20ms |
| **Total** | **Bid acknowledgment** | **< 200ms (p99)** |

### 7.2 Idempotency Key Handling

```typescript
// Client generates: crypto.randomUUID() per bid attempt
// Server validates:

async function processBid(participantId: string, amount: number, idempotencyKey: string) {
  // Check if already processed (deduplication)
  const existing = await db.query.auctionBids.findFirst({
    where: eq(auctionBids.idempotencyKey, idempotencyKey)
  });
  
  if (existing) {
    // Return cached result - safe retry
    return { success: true, newBid: existing.amount, duplicate: true };
  }
  
  // Process new bid...
  const result = await doBidProcessing(...);
  
  // Store with idempotency key (UNIQUE constraint prevents duplicates)
  await db.insert(auctionBids).values({
    ...bidData,
    idempotencyKey
  }).onConflictDoNothing({ target: auctionBids.idempotencyKey });
  
  return result;
}
```

---

## 8. Scaling & Performance

### 8.1 Connection Handling

| Metric | Target | Implementation |
|--------|--------|----------------|
| Max connections/worker | 10,000 | Socket.IO default, tune `maxHttpBufferSize` |
| Rooms/worker | 100+ | Each room ~10-50 sockets |
| Message throughput | 10k msg/sec | Compact deltas, binary protocol (msgpack optional) |
| Memory per room | < 10MB | Engine state + participant sockets |

### 8.2 Broadcast Optimization

```typescript
// Instead of full state broadcast, send compact deltas

// BAD: Full state (300 players × 50 fields)
socket.to(`room:${roomId}`).emit('auction:state', fullState);

// GOOD: Compact delta (only changed fields)
socket.to(`room:${roomId}`).emit('auction:bid_update', {
  playerId: 'p123',
  bid: 15000000,           // 1.5 Cr in paise
  franchiseId: 'frc_mumbai',
  franchiseShortName: 'MI',
  participantId: 'part_456',
  isAi: false,
  timer: { remainingSeconds: 28, hammerStage: 0, expiresAt: '...' },
  nextValidBid: 17500000,  // 1.75 Cr (₹25L increment)
  bidOrder: 3
});
```

### 8.3 Database Write Optimization

```typescript
// Batch non-critical writes
class BatchedActivityLogger {
  private buffer: AuctionActivityItem[] = [];
  private flushInterval: NodeJS.Timeout;
  
  log(item: AuctionActivityItem) {
    this.buffer.push(item);
    if (this.buffer.length >= 50) this.flush();
  }
  
  private async flush() {
    if (this.buffer.length === 0) return;
    const items = this.buffer.splice(0);
    await db.insert(auctionActivityLog).values(items.map(toDb));
  }
}

// Critical writes (bids, franchise state) - synchronous, not batched
// Non-critical (activity log, gameplay events) - batched
```

---

## 9. Error Handling & Recovery

### 9.1 Error Codes

| Code | HTTP | Socket | Description | Recoverable |
|------|------|--------|-------------|-------------|
| `ROOM_NOT_FOUND` | 404 | error | Room code invalid | No |
| `ROOM_FULL` | 409 | error | Max participants reached | No |
| `AUCTION_NOT_ACTIVE` | 409 | error | Auction not started/ended | No |
| `NOT_YOUR_TURN` | 409 | bid_rejected | Bid out of turn | Yes (wait) |
| `BID_TOO_LOW` | 409 | bid_rejected | Below increment | Yes (increase) |
| `INSUFFICIENT_PURSE` | 409 | bid_rejected | Purse exhausted | No |
| `PLAYER_NOT_AVAILABLE` | 409 | bid_rejected | Player sold/unsold | No |
| `IDENTITY_CONFLICT` | 409 | error | Duplicate participant | No |
| `TOKEN_EXPIRED` | 401 | reconnect_ack | Reconnection token expired | No (rejoin) |
| `ENGINE_UNAVAILABLE` | 503 | error | Engine restarting | Yes (retry) |
| `DATABASE_ERROR` | 500 | error | DB write failed | Yes (retry) |

### 9.2 Circuit Breaker for Database

```typescript
class DatabaseCircuitBreaker {
  private failures = 0;
  private lastFailure = 0;
  private state: 'closed' | 'open' | 'half-open' = 'closed';
  private readonly THRESHOLD = 5;
  private readonly TIMEOUT = 30000; // 30s
  
  async execute<T>(operation: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.lastFailure > this.TIMEOUT) {
        this.state = 'half-open';
      } else {
        throw new Error('CIRCUIT_OPEN');
      }
    }
    
    try {
      const result = await operation();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
    }
  }
  
  private onSuccess() {
    this.failures = 0;
    this.state = 'closed';
  }
  
  private onFailure() {
    this.failures++;
    this.lastFailure = Date.now();
    if (this.failures >= this.THRESHOLD) {
      this.state = 'open';
    }
  }
}
```

---

## 10. Monitoring & Observability

### 10.1 Key Metrics

| Metric | Type | Alert Threshold |
|--------|------|-----------------|
| `bid_ack_latency_p99` | Histogram | > 200ms |
| `active_rooms` | Gauge | > 150 |
| `connections_per_worker` | Gauge | > 8000 |
| `engine_restarts_total` | Counter | > 5/min |
| `reconnection_success_rate` | Ratio | < 95% |
| `db_write_latency_p99` | Histogram | > 100ms |
| `circuit_breaker_open` | Gauge | > 0 |

### 10.2 Structured Logging

```typescript
// Every bid, pass, host action logged with correlation ID
logger.info('bid_processed', {
  correlationId: idempotencyKey,
  roomId,
  sessionId,
  participantId,
  franchiseId,
  playerId,
  amount,
  latencyMs: Date.now() - startTime,
  isAi: false
});
```

---

## 11. Client-Side Integration (use-room-socket)

### 11.1 Hook Responsibilities

```typescript
// src/lib/realtime/use-room-socket.ts - Key Functions

export function useRoomSocket(roomCode: string) {
  // 1. Connection lifecycle
  // 2. Automatic reconnection with token
  // 3. Stale snapshot filtering (clientStateVersion)
  // 4. Optimistic UI updates + server confirmation
  // 4. Event handlers for all ServerToClientEvents
  // 5. Typed emit helpers for ClientToServerEvents
  
  // Returns:
  // - socket: Socket instance
  // - state: AuctionStateSnapshot (reactive)
  // - actions: { bid, pass, hostStart, hostPause, ... }
  // - connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'reconnecting'
}
```

### 11.2 Optimistic Update Pattern

```typescript
// Client places bid
const handleBid = async (amount: number) => {
  const idempotencyKey = crypto.randomUUID();
  
  // 1. Optimistic update
  setState(prev => ({
    ...prev,
    currentBid: amount,
    leadingFranchiseId: myFranchiseId,
    timer: { ...prev.timer, remainingSeconds: 30, hammerStage: 0 }
  }));
  
  // 2. Send to server
  const ack = await socket.emitWithAck('auction:bid', { amount, idempotencyKey });
  
  // 3. Handle response
  if (!ack.success) {
    // Rollback optimistic update
    setState(prev => rollbackBid(prev, idempotencyKey));
    showError(ack.error.message);
  } else if (ack.duplicate) {
    // Already processed - state already correct
  }
  // Success: state already matches (or will on broadcast)
};
```

---

## 12. Testing Strategy

### 12.1 Unit Tests

- AuctionEngine: bid validation, timer logic, hammer stages, AI decisions
- PresenceTracker: multi-tab join/leave, grace period, reconnection
- Bid processing: idempotency, concurrency, validation rules

### 12.2 Integration Tests

- Full bid flow: client → socket → engine → DB → broadcast
- Reconnection: disconnect → grace period → reconnect → state sync
- Host actions: pause/resume/force-next/end
- Multi-room isolation

### 12.3 Load Tests

- 100 rooms × 10 participants = 1000 concurrent connections
- Bid storm: 100 bids/second across rooms
- Reconnection storm: 500 simultaneous reconnects
- Measure: latency, memory, CPU, DB connections

---

**Document Owner:** Realtime Engineering Team  
**Next Review:** Phase 1 Implementation Kickoff