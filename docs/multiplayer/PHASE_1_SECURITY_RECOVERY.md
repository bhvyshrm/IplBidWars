# Phase 1 Security & Recovery Design

**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Draft for Review

---

## 1. Overview

This document defines security controls, authentication/authorization policies, rate limiting, audit logging, and failure recovery procedures for Phase 1 multiplayer auctions. Security is defense-in-depth: authentication at connection, authorization per action, rate limits per participant, and full audit trail for every bid.

---

## 2. Authentication & Identity

### 2.1 Connection Authentication (Socket.IO)

```
Client                          Server
  │                                │
  │ Connect with auth:             │
  │ {                              │
  │   token: "JWT",                │
  │   roomCode: "ABC123",          │
  │   role: "participant"          │
  │ }                              │
  ├───────────────────────────────►│
  │                                │ Validate JWT (verify signature, expiry)
  │                                │ Check room exists & active
  │                                │ Match userId to participant in room
  │                                │ Check participant status (ACTIVE/DISCONNECTED)
  │                                │                                │
  │ ◄──────────────────────────────│ { success: true, participantId }
  │                                │
```

**JWT Requirements:**
- Issued by NextAuth.js (or equivalent auth provider)
- Claims: `sub` (userId), `email`, `role`, `iat`, `exp` (15min access, 30d refresh)
- Stored in HttpOnly cookie + sent via `Authorization: Bearer` header for REST, `auth.token` for Socket.IO

### 2.2 Reconnection Token (Separate from JWT)

```
On Join:
  Generate: crypto.randomBytes(32) → token
  Store hash: SHA256(token) in reconnection_tokens
  Return: token to client (stored in memory/localStorage)

On Reconnect:
  Client sends: { token, participantId }
  Server verifies: hash(token) === stored_hash AND expires_at > NOW
  On success: mark used_at = NOW, allow reconnection
```

---

## 3. Authorization Matrix

### 3.1 Participant Actions

| Action | Endpoint/Event | Preconditions | Auth Check |
|--------|---------------|---------------|------------|
| Place Bid | `auction:bid` | `session.status = ACTIVE`, `isOnline = true`, `purse >= bid`, `overseas limit OK`, `bid >= minIncrement` | `participantId === socket.participantId` |
| Pass | `auction:pass` | `session.status = ACTIVE`, `isOnline = true` | `participantId === socket.participantId` |
| Join Room | `room:join` | Room exists, `status = PENDING` or `POOL_INTRO`, not full | User is registered participant |
| Ready | `room:ready` | In room, not already ready | `participantId === socket.participantId` |

### 3.2 Host Actions (Elevated)

| Action | Endpoint/Event | Preconditions | Auth Check |
|--------|---------------|---------------|------------|
| Start Auction | `auction:host:start` | `session.status = PENDING` or `POOL_INTRO`, `participants >= 2` | `participant.isHost = true` |
| Pause | `auction:host:pause` | `session.status = ACTIVE` | `participant.isHost = true` |
| Resume | `auction:host:resume` | `session.status = PAUSED` | `participant.isHost = true` |
| Force Next | `auction:host:force-next` | `session.status = ACTIVE` | `participant.isHost = true` |
| End Auction | `auction:host:end` | Any active state | `participant.isHost = true` |
| Kick Participant | `auction:host:kick` | `session.status != COMPLETED` | `participant.isHost = true` AND `target != host` |
| Update Room Settings | `room:settings_update` | `session.status = PENDING` | `participant.isHost = true` |

### 3.3 Spectator Actions

| Action | Endpoint/Event | Preconditions |
|--------|---------------|---------------|
| View Auction | `spectate:join` | Room exists, `spectators_enabled = true`, room not full |

---

## 4. Rate Limiting

### 4.1 Socket.IO Connection Limits

| Limit | Value | Enforcement |
|-------|-------|-------------|
| Connections per IP | 50 | Load balancer / Socket.IO `io.engine.on('connection')` |
| Rooms per user | 5 | Application logic on join |
| Reconnect attempts/minute | 10 | Token validation tracks attempts |

### 4.2 Action Rate Limits (Per Participant)

| Action | Limit | Window | Exceed Response |
|--------|-------|--------|-----------------|
| Bid | 30 | 60 seconds | `RATE_LIMITED` ack, 5s backoff |
| Pass | 60 | 60 seconds | `RATE_LIMITED` ack |
| Host Actions | 10 | 60 seconds | `RATE_LIMITED` ack |
| Chat/Emoji | 20 | 30 seconds | Silent drop |

**Implementation:**
```typescript
// Token bucket per participant per action type
const rateLimiter = new Map<string, TokenBucket>(); // key: `${participantId}:${actionType}`

function checkRateLimit(participantId: string, action: string): boolean {
  const bucket = getOrCreateBucket(participantId, action);
  return bucket.consume(1);
}
```

---

## 5. Data Protection & Privacy

### 5.1 Sensitive Data Handling

| Data Type | Protection |
|-----------|------------|
| JWT Tokens | HttpOnly cookies only; never in URLs/logs |
| Reconnection Tokens | SHA256 hashed in DB; plaintext never logged |
| Bid Amounts | Transmitted over WSS (TLS 1.3); encrypted at rest in Neon |
| User PII (email, name) | Not transmitted over Socket.IO; only `participantId`, `franchiseId`, `shortName` |
| Chat Messages | Sanitized (XSS prevention); stored 30 days |

### 5.2 GDPR / Data Retention

| Table | Retention | Deletion Trigger |
|-------|-----------|------------------|
| `rooms`, `participants` | 90 days after `COMPLETED` | Cron job |
| `auction_sessions`, `auction_bids`, `auction_activity_log` | 1 year | Manual archive |
| `reconnection_tokens` | 24 hours | TTL index / cron |
| `gameplay_events` | 30 days | Cron job |
| `user_feedback` | 1 year | Manual |

---

## 6. Audit Logging

### 6.1 Immutable Audit Trail

Every state-changing action writes to `auction_activity_log`:

```typescript
interface AuditEntry {
  id: string;                    // UUID
  sessionId: string;             // FK
  participantId: string | null;  // Null for system/host actions
  actionType: string;            // 'BID', 'PASS', 'HOST_START', 'PAUSE', 'RESUME', 'FORCE_NEXT', 'END', 'KICK', 'AI_TAKEOVER', 'RECONNECT'
  payload: Record<string, any>;  // Action-specific data (bid amount, reason, etc.)
  result: 'SUCCESS' | 'REJECTED' | 'ERROR';
  errorCode?: string;
  ipAddress?: string;            // Hashed
  userAgent?: string;            // Truncated
  timestamp: Date;               // Server time
  correlationId: string;         // Links related events (e.g., bid + ack)
}
```

### 6.2 Critical Actions Always Audited

- All bid attempts (success + rejection)
- Host actions (pause, resume, force-next, end, kick)
- Participant connect/disconnect/reconnect
- AI takeover events
- Room setting changes
- Auction state transitions

---

## 7. Input Validation & Sanitization

### 7.1 Bid Validation

```typescript
const BidSchema = z.object({
  amount: z.number()
    .int()
    .positive()
    .max(100_000_000_00) // 1000 Cr max in paise
    .multipleOf(100),    // Paise precision
  idempotencyKey: z.string().uuid(),
  playerId: z.string().uuid().optional()
});
```

### 7.2 Socket Event Validation

All `ClientToServerEvents` validated with Zod schemas on server. Invalid payloads:
- Return `error: { code: 'INVALID_PAYLOAD', message: '...' }`
- Log security event
- Increment rate limit counter

---

## 8. Failure Recovery Procedures

### 8.1 Database Failure

| Scenario | Detection | Recovery |
|----------|-----------|----------|
| Write timeout | Circuit breaker opens | Return `ENGINE_UNAVAILABLE`; client retries with exponential backoff |
| Connection pool exhaustion | Pool metrics alert | Scale read replicas; queue non-critical writes |
| Migration conflict | Deployment health check | Rollback migration; investigate |

### 8.2 Socket.IO Server Failure

```
┌─────────────────────────────────────────────────────────────┐
                    WORKER CRASH / RESTART
└─────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
                    ┌─────────────────────────────┐
                    │ Load balancer detects       │
                    │ unhealthy worker (health    │
                    │ check / SIGTERM)            │
                    └──────────────┬──────────────┘
                                   │
                                   ▼
                    ┌─────────────────────────────┐
                    │ New worker claims room      │
                    │ via advisory lock           │
                    └──────────────┬──────────────┘
                                   │
                                   ▼
                    ┌─────────────────────────────┐
                    │ AuctionEngineManager        │
                    │ .getOrCreateEngine()        │
                    │  1. Load session from DB    │
                    │  2. Load engine state from  │
                    │     auction_engine_state    │
                    │  3. mergeDbSnapshot()       │
                    │  4. Resume timer            │
                    └──────────────┬──────────────┘
                                   │
                                   ▼
                    ┌─────────────────────────────┐
                    │ Clients reconnect           │
                    │ (auto-reconnect with token) │
                    │ Receive full snapshot       │
                    │ or delta sync               │
                    └─────────────────────────────┘
```

**Recovery Time Objective (RTO):** < 5 seconds  
**Recovery Point Objective (RPO):** 0 (all state in PostgreSQL)

### 8.3 Participant Disconnection & Grace Period

| Phase | Duration | Behavior |
|-------|----------|----------|
| **Online** | - | Normal bidding |
| **Disconnected** | 0-30s (participant) / 0-60s (host) | Timer pauses for host disconnect; AI takes over for participant |
| **Grace Period** | Configurable (default 30/60s) | `room:participant_disconnected` broadcast with `gracePeriodEndsAt` |
| **AI Takeover** | After grace period | `participant.statusV2 = 'AI_TAKEOVER'`; `franchise_state.aiTakeoverAt = now`; AI bids per strategy |
| **Reconnect** | Before grace period ends | Token validated; state synced; AI control relinquished |
| **Permanent Leave** | After grace period | If host: new host elected; If participant: AI permanent |

### 8.4 Host Disconnection Election

```
Host disconnects
      │
      ▼
60s grace period (longer than participant)
      │
      ├─► Host reconnects within 60s → Resumes control
      │
      └─► Host does not reconnect
            │
            ▼
      Elect new host:
      1. Oldest active co-host (isCoHost = true)
      2. Else: Oldest active participant (joinedAt ASC)
      3. Else: Room creator (if still in room)
      4. Else: Auction PAUSED until manual intervention
            │
            ▼
      Broadcast: room:host_changed { newHostParticipantId }
      New host can: host:resume, host:end, etc.
```

---

## 9. Security Headers & Transport

### 9.1 Socket.IO Security

```typescript
// Server configuration
const io = new Server(httpServer, {
  cors: {
    origin: process.env.NEXT_PUBLIC_APP_URL, // Single origin
    credentials: true
  },
  transports: ['websocket', 'polling'], // WebSocket preferred
  pingInterval: 10000,
  pingTimeout: 5000,
  maxHttpBufferSize: 1e6 // 1MB
});

// Per-connection auth middleware
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  const roomCode = socket.handshake.auth.roomCode;
  
  if (!token || !roomCode) {
    return next(new Error('AUTH_REQUIRED'));
  }
  
  verifyJWT(token).then(payload => {
    socket.data.userId = payload.sub;
    socket.data.roomCode = roomCode;
    next();
  }).catch(() => next(new Error('INVALID_TOKEN')));
});
```

### 9.2 CORS & CSP

- **CORS:** Single origin (production), `credentials: true`
- **CSP:** `connect-src 'self' wss://<socket-domain>; script-src 'self' 'nonce-...'`
- **HSTS:** Enforced via load balancer / CDN

---

## 10. Incident Response Runbook

### 10.1 Severity Levels

| Level | Definition | Response Time | Examples |
|-------|------------|---------------|----------|
| **SEV-1** | Data loss, auction corruption, security breach | < 15 min | Bid recorded incorrectly, DB outage, token leak |
| **SEV-2** | Major feature down, > 10% users affected | < 1 hour | All auctions paused, reconnection broken |
| **SEV-3** | Minor issue, workaround exists | < 4 hours | Spectator view broken, chat delayed |
| **SEV-4** | Cosmetic, no user impact | Next sprint | Typo in error message |

### 10.2 SEV-1: Auction State Corruption

1. **Detect:** Alert on `bid_ack_latency_p99 > 500ms` or `engine_restarts > 5/min`
2. **Contain:** Pause affected room(s) via `host:pause` (admin API)
3. **Diagnose:** Query `auction_activity_log` for anomaly; compare engine state vs DB
4. **Recover:** 
   - If single room: Restart engine, clients reconnect
   - If systemic: Rollback deployment, investigate migration
5. **Postmortem:** Within 24h, document root cause, action items

### 10.3 Security Breach (Token Leak)

1. **Revoke:** Invalidate all reconnection tokens for affected room
2. **Rotate:** Force JWT refresh for affected users
3. **Audit:** Check `auction_activity_log` for unauthorized actions
4. **Notify:** If PII exposed, follow data breach notification process

---

## 11. Testing Security Controls

### 11.1 Penetration Test Scenarios

| Test | Expected Result |
|------|-----------------|
| Connect without JWT | `AUTH_REQUIRED` error |
| Connect with expired JWT | `INVALID_TOKEN` error |
| Connect with another user's JWT | `IDENTITY_CONFLICT` or participant mismatch |
| Bid exceeding purse | `INSUFFICIENT_PURSE` rejection |
| Bid below increment | `BID_TOO_LOW` rejection |
| Host action by non-host | `NOT_HOST` error |
| Replay attack (reused idempotency key) | `DUPLICATE_BID` acknowledged |
| 100 rapid bids from one participant | `RATE_LIMITED` after 30 |
| Reconnection with expired token | `TOKEN_EXPIRED`, must rejoin |
| SQL injection in roomCode | Parameterized query, no effect |

### 11.2 Load & Chaos Tests

- **Chaos Monkey:** Random worker kill during active auction → verify < 5s recovery
- **Network Partition:** Simulate 30s disconnect → verify grace period & AI takeover
- **DB Failure:** Kill DB connections → verify circuit breaker, graceful degradation
- **Reconnection Storm:** 500 simultaneous reconnects → verify no thundering herd

---

**Document Owner:** Security Engineering Team  
**Next Review:** Phase 1 Implementation Kickoff