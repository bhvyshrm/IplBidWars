# Phase 1 Database Blueprint

**Version:** 1.0  
**Date:** 2026-12-18  
**Status:** Draft for Review

---

## 1. Overview

This document defines the complete database schema for Phase 1 multiplayer support. It preserves all **12 existing tables** and **4 enums** from the Phase 0 schema (verified 1:1 match with migrations 0000-0011) and adds **3 new tables**, **2 new enums**, and **column modifications** to support multiplayer.

**Design Principles:**
- Zero breaking changes to single-player schema
- All new columns nullable or with safe defaults
- Foreign keys preserve referential integrity
- Indexes optimized for multiplayer query patterns

---

## 2. Existing Schema (Preserved - 12 Tables, 4 Enums)

### 2.1 Existing Enums (4)

```sql
-- Game mode: single-player vs multiplayer
CREATE TYPE game_mode AS ENUM ('SOLO', 'MULTIPLAYER');

-- AI difficulty levels
CREATE TYPE ai_difficulty AS ENUM ('EASY', 'MEDIUM', 'HARD');

-- Room status lifecycle
CREATE TYPE room_status AS ENUM ('WAITING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- Participant status in room
CREATE TYPE participant_status AS ENUM ('JOINED', 'READY', 'LEFT');

-- Pool intro phase (shared)
CREATE TYPE pool_intro_phase AS ENUM ('NONE', 'COUNTDOWN', 'BRIEFING');

-- Pool intro type (shared)
CREATE TYPE pool_intro_type AS ENUM ('MARQUEE', 'CAPTAINS', 'ALL_ROUNDERS', 'SPECIALISTS', 'UNCAPPED', 'SET_O');
```

### 2.2 Existing Tables (12) - Verified Against Migrations

| # | Table | Purpose | Key Columns |
|---|-------|---------|-------------|
| 1 | `rooms` | Auction room metadata | `id`, `code`, `name`, `host_id`, `status`, `game_mode`, `max_participants`, `settings` (JSONB) |
| 2 | `participants` | Users in a room | `id`, `room_id`, `user_id`, `franchise_id`, `status`, `joined_at` |
| 3 | `players` | Master player catalog (300 players) | `id`, `code`, `name`, `nationality`, `role`, `base_price`, `set_code`, `stats` (JSONB) |
| 4 | `auction_sessions` | Live auction instance | `id`, `room_id`, `status`, `current_set_code`, `current_player_index`, `current_player_id`, `current_bid`, `timer_expires_at`, `state_version` |
| 5 | `auction_players` | Player state per auction | `id`, `session_id`, `player_id`, `status`, `sold_price`, `sold_to_franchise_id` |
| 6 | `auction_franchise_states` | Franchise state per auction | `id`, `session_id`, `franchise_id`, `participant_id`, `purse`, `spent`, `slots_filled`, `overseas_filled`, `purchased_players` (JSONB) |
| 7 | `auction_bids` | Bid history | `id`, `session_id`, `player_id`, `franchise_id`, `participant_id`, `amount`, `is_winning`, `bid_order`, `idempotency_key` |
| 8 | `unsold_players_log` | Set O / unsold tracking | `id`, `session_id`, `player_id`, `original_set_code`, `round_number`, `base_price_at_unsold` |
| 9 | `auction_set_orders` | Set order per auction | `id`, `session_id`, `set_code`, `player_ids` (JSONB), `current_position`, `status` |
| 10 | `auction_activity_log` | Audit trail | `id`, `session_id`, `type`, `player_id`, `franchise_id`, `participant_id`, `amount`, `message`, `metadata` (JSONB), `sequence_in_lot` |
| 11 | `gameplay_events` | Analytics events | `id`, `session_id`, `event_type`, `payload` (JSONB), `timestamp` |
| 12 | `user_feedback` | Post-auction feedback | `id`, `session_id`, `participant_id`, `rating`, `comments` |

---

## 3. New Schema Additions (Phase 1)

### 3.1 New Enums (2)

```sql
-- Extended participant status for multiplayer
CREATE TYPE participant_status_v2 AS ENUM (
  'JOINED',       -- Just joined, not ready
  'READY',        -- Ready for auction start
  'ACTIVE',       -- Auction in progress, participating
  'DISCONNECTED', -- Lost connection, in grace period
  'LEFT',         -- Voluntarily left (preserves data)
  'KICKED',       -- Removed by host
  'AI_TAKOVER'    -- AI took over after disconnect
);

-- Spectator/observer status
CREATE TYPE spectator_status AS ENUM (
  'ACTIVE',       -- Currently watching
  'LEFT'          -- Left spectator mode
);
```

### 3.2 New Tables (3)

#### 3.2.1 `spectators` - Observer/Viewer Tracking

```sql
CREATE TABLE spectators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id UUID NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,  -- References auth.users (external)
  participant_id UUID REFERENCES participants(id) ON DELETE SET NULL,  -- If participant switches to spectate
  status spectator_status NOT NULL DEFAULT 'ACTIVE',
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  left_at TIMESTAMPTZ,
  UNIQUE (room_id, user_id)  -- One spectator seat per user per room
);

CREATE INDEX idx_spectators_room_id ON spectators(room_id);
CREATE INDEX idx_spectators_user_id ON spectators(user_id);
CREATE INDEX idx_spectators_status ON spectators(status);
```

**Purpose:** Track read-only observers. Separate from participants to not count toward `max_participants`.

#### 3.2.2 `reconnection_tokens` - Secure Reconnection

```sql
CREATE TABLE reconnection_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,  -- SHA-256 hash of token (never store plaintext)
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (participant_id)  -- One active token per participant
);

CREATE INDEX idx_reconnection_tokens_participant ON reconnection_tokens(participant_id);
CREATE INDEX idx_reconnection_tokens_expires ON reconnection_tokens(expires_at);
```

**Purpose:** Secure reconnection after disconnect. Token issued on join, validated on reconnect. Expires after grace period (30s) + buffer.

#### 3.2.3 `auction_engine_state` - Engine Persistence (Optional but Recommended)

```sql
CREATE TABLE auction_engine_state (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL UNIQUE REFERENCES auction_sessions(id) ON DELETE CASCADE,
  engine_state JSONB NOT NULL,  -- Serialized AuctionEngine internal state
  timer_state JSONB NOT NULL,   -- Timer: { remainingSeconds, hammerStage, expiresAt }
  ai_state JSONB,               -- AI: { nextActionAt, pendingFranchiseId, difficulty }
  hammer_state JSONB,           -- Hammer: { stage, franchiseId, countdownEndsAt }
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_auction_engine_state_session ON auction_engine_state(session_id);
```

**Purpose:** Persist in-memory engine state for fast recovery without full `mergeDbSnapshot`. Written every 5s during auction.

---

### 3.3 Column Modifications to Existing Tables

#### 3.3.1 `participants` - Critical Fixes

```sql
-- Add new columns (backward compatible)
ALTER TABLE participants 
  ADD COLUMN IF NOT EXISTS status_v2 participant_status_v2 DEFAULT 'JOINED',
  ADD COLUMN IF NOT EXISTS left_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS left_reason TEXT,
  ADD COLUMN IF NOT EXISTS is_host BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS socket_id TEXT,  -- Current active socket
  ADD COLUMN IF NOT EXISTS last_heartbeat TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reconnection_token_id UUID REFERENCES reconnection_tokens(id);

-- Migrate existing status values
UPDATE participants 
SET status_v2 = CASE 
  WHEN status = 'JOINED' THEN 'JOINED'::participant_status_v2
  WHEN status = 'READY' THEN 'READY'::participant_status_v2
  WHEN status = 'LEFT' THEN 'LEFT'::participant_status_v2
  ELSE 'JOINED'::participant_status_v2
END;

-- New indexes for multiplayer queries
CREATE INDEX IF NOT EXISTS idx_participants_room_status ON participants(room_id, status_v2);
CREATE INDEX IF NOT EXISTS idx_participants_socket ON participants(socket_id);
CREATE INDEX IF NOT EXISTS idx_participants_host ON participants(room_id) WHERE is_host = TRUE;
```

**Critical:** Remove `ON DELETE CASCADE` from `participants` → `auction_franchise_states` and `auction_bids` (see Migration section).

#### 3.3.2 `rooms` - Multiplayer Settings

```sql
ALTER TABLE rooms
  ADD COLUMN IF NOT EXISTS max_spectators INTEGER NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS auto_start_at TIMESTAMPTZ,  -- Scheduled start
  ADD COLUMN IF NOT EXISTS host_reconnect_deadline TIMESTAMPTZ,  -- Host grace period
  ADD COLUMN IF NOT EXISTS auction_paused_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS pause_reason TEXT;
```

#### 3.3.3 `auction_sessions` - Engine Sync

```sql
ALTER TABLE auction_sessions
  ADD COLUMN IF NOT EXISTS engine_state_version INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_engine_sync TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS host_participant_id UUID REFERENCES participants(id),
  ADD COLUMN IF NOT EXISTS pause_initiated_by UUID REFERENCES participants(id);
```

#### 3.3.4 `auction_franchise_states` - Online Status

```sql
ALTER TABLE auction_franchise_states
  ADD COLUMN IF NOT EXISTS is_online BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS last_action_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS ai_takeover_at TIMESTAMPTZ;
```

---

## 4. Entity Relationship Diagram (Mermaid)

```mermaid
erDiagram
    %% Existing Tables (Preserved)
    ROOMS ||--o{ PARTICIPANTS : "has"
    ROOMS ||--o{ AUCTION_SESSIONS : "hosts"
    ROOMS ||--o{ SPECTATORS : "observed by"
    
    PARTICIPANTS ||--o{ AUCTION_FRANCHISE_STATES : "controls"
    PARTICIPANTS ||--o{ AUCTION_BIDS : "places"
    PARTICIPANTS ||--o{ RECONNECTION_TOKENS : "has"
    
    AUCTION_SESSIONS ||--o{ AUCTION_PLAYERS : "tracks"
    AUCTION_SESSIONS ||--o{ AUCTION_FRANCHISE_STATES : "manages"
    AUCTION_SESSIONS ||--o{ AUCTION_BIDS : "records"
    AUCTION_SESSIONS ||--o{ UNSOLD_PLAYERS_LOG : "logs"
    AUCTION_SESSIONS ||--o{ AUCTION_SET_ORDERS : "orders"
    AUCTION_SESSIONS ||--o{ AUCTION_ACTIVITY_LOG : "audits"
    AUCTION_SESSIONS ||--o{ GAMEPLAY_EVENTS : "generates"
    AUCTION_SESSIONS ||--o{ USER_FEEDBACK : "receives"
    AUCTION_SESSIONS ||--o| AUCTION_ENGINE_STATE : "persists"
    
    PLAYERS ||--o{ AUCTION_PLAYERS : "instantiated as"
    PLAYERS ||--o{ AUCTION_BIDS : "bid on"
    PLAYERS ||--o{ UNSOLD_PLAYERS_LOG : "logged as unsold"
    
    FRANCHISES ||--o{ AUCTION_FRANCHISE_STATES : "state for"
    FRANCHISES ||--o{ AUCTION_BIDS : "bids by"
    
    %% New Tables (Phase 1)
    SPECTATORS }|--|| USERS : "auth user"
    RECONNECTION_TOKENS }|--|| PARTICIPANTS : "belongs to"
    AUCTION_ENGINE_STATE }|--|| AUCTION_SESSIONS : "snapshots"
    
    %% Key Entities
    ROOMS {
        uuid id PK
        text code UK
        text name
        uuid host_id
        room_status status
        game_mode game_mode
        int max_participants
        int max_spectators
        jsonb settings
        timestamptz auto_start_at
        timestamptz created_at
    }
    
    PARTICIPANTS {
        uuid id PK
        uuid room_id FK
        uuid user_id
        uuid franchise_id FK
        participant_status_v2 status_v2
        boolean is_host
        text socket_id
        timestamptz last_heartbeat
        timestamptz left_at
        text left_reason
        uuid reconnection_token_id FK
        timestamptz joined_at
    }
    
    SPECTATORS {
        uuid id PK
        uuid room_id FK
        uuid user_id
        uuid participant_id FK
        spectator_status status
        timestamptz joined_at
        timestamptz left_at
    }
    
    RECONNECTION_TOKENS {
        uuid id PK
        uuid participant_id FK
        text token_hash
        timestamptz expires_at
        timestamptz used_at
        timestamptz created_at
    }
    
    AUCTION_SESSIONS {
        uuid id PK
        uuid room_id FK
        text status
        text current_set_code
        int current_player_index
        uuid current_player_id FK
        bigint current_bid
        timestamptz timer_expires_at
        int state_version
        int engine_state_version
        timestamptz last_engine_sync
        uuid host_participant_id FK
        uuid pause_initiated_by FK
        timestamptz created_at
    }
    
    AUCTION_ENGINE_STATE {
        uuid id PK
        uuid session_id FK UK
        jsonb engine_state
        jsonb timer_state
        jsonb ai_state
        jsonb hammer_state
        timestamptz updated_at
    }
    
    AUCTION_FRANCHISE_STATES {
        uuid id PK
        uuid session_id FK
        uuid franchise_id FK
        uuid participant_id FK
        bigint purse
        bigint spent
        int slots_filled
        int overseas_filled
        jsonb purchased_players
        boolean is_online
        timestamptz last_action_at
        timestamptz ai_takeover_at
    }
    
    AUCTION_BIDS {
        uuid id PK
        uuid session_id FK
        uuid player_id FK
        uuid franchise_id FK
        uuid participant_id FK
        bigint amount
        boolean is_winning
        int bid_order
        text idempotency_key UK
        timestamptz created_at
    }
    
    AUCTION_PLAYERS {
        uuid id PK
        uuid session_id FK
        uuid player_id FK
        text status
        bigint sold_price
        uuid sold_to_franchise_id FK
    }
    
    UNSOLD_PLAYERS_LOG {
        uuid id PK
        uuid session_id FK
        uuid player_id FK
        text original_set_code
        int round_number
        bigint base_price_at_unsold
        timestamptz created_at
    }
    
    AUCTION_SET_ORDERS {
        uuid id PK
        uuid session_id FK
        text set_code
        jsonb player_ids
        int current_position
        text status
    }
    
    AUCTION_ACTIVITY_LOG {
        uuid id PK
        uuid session_id FK
        text type
        uuid player_id FK
        uuid franchise_id FK
        uuid participant_id FK
        bigint amount
        text message
        jsonb metadata
        int sequence_in_lot
        timestamptz created_at
    }
    
    PLAYERS {
        uuid id PK
        text code UK
        text name
        text nationality
        text role
        bigint base_price
        text set_code
        jsonb stats
    }
    
    FRANCHISES {
        uuid id PK
        text code UK
        text name
        text short_name
        text city
        text motto
        text home_ground
        text primary_color
        text secondary_color
        text text_color
        text accent_color
    }
```

---

## 5. Key Indexes for Multiplayer Performance

```sql
-- Critical multiplayer query patterns
CREATE INDEX IF NOT EXISTS idx_auction_bids_session_player 
  ON auction_bids(session_id, player_id, bid_order DESC);

CREATE INDEX IF NOT EXISTS idx_auction_bids_idempotency 
  ON auction_bids(idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_auction_franchise_states_session_participant 
  ON auction_franchise_states(session_id, participant_id);

CREATE INDEX IF NOT EXISTS idx_auction_players_session_status 
  ON auction_players(session_id, status);

CREATE INDEX IF NOT EXISTS idx_auction_activity_log_session_sequence 
  ON auction_activity_log(session_id, created_at, sequence_in_lot);

CREATE INDEX IF NOT EXISTS idx_participants_room_online 
  ON participants(room_id, status_v2) WHERE status_v2 IN ('ACTIVE', 'DISCONNECTED');
```

---

## 6. Migration Plan (Phase 1 → Phase 2)

### 6.1 Phase 1 Migrations (Code-First, No Breaking Changes)

| Migration | Description | Risk |
|-----------|-------------|------|
| `0012_add_participant_status_v2` | Add `status_v2` column, migrate data | Low |
| `0013_add_spectators_table` | Create spectators table | Low |
| `0014_add_reconnection_tokens` | Create reconnection_tokens table | Low |
| `0014_add_auction_engine_state` | Create auction_engine_state table | Low |
| `0015_add_room_multiplayer_cols` | Add max_spectators, auto_start_at, etc. | Low |
| `0016_add_session_engine_cols` | Add engine_state_version, host_participant_id | Low |
| `0017_add_franchise_online_cols` | Add is_online, ai_takeover_at | Low |
| `0018_remove_cascade_deletes` | **CRITICAL**: Remove FK cascades from participants | Medium |

### 6.2 Phase 2 Migrations (Breaking - After Phase 1 Stable)

| Migration | Description |
|-----------|-------------|
| Drop `rooms.bid_increment` column | Replaced by hardcoded two-tier rule |
| Drop `participants.status` (old enum) | Replace with `status_v2` |
| Add `participant_status_v2` as primary status | Rename enum |
| Drop unused `rooms.settings.bid_increment` | Cleanup |

---

## 7. Row-Level Security (RLS) Policies

```sql
-- Enable RLS on new tables
ALTER TABLE spectators ENABLE ROW LEVEL SECURITY;
ALTER TABLE reconnection_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE auction_engine_state ENABLE ROW LEVEL SECURITY;

-- Spectators: users can see spectators in rooms they're in
CREATE POLICY spectators_select ON spectators
  FOR SELECT USING (
    room_id IN (
      SELECT room_id FROM participants WHERE user_id = auth.uid()
      UNION
      SELECT room_id FROM spectators WHERE user_id = auth.uid()
    )
  );

-- Reconnection tokens: only owner can read
CREATE POLICY reconnection_tokens_owner ON reconnection_tokens
  FOR ALL USING (participant_id IN (
    SELECT id FROM participants WHERE user_id = auth.uid()
  ));

-- Engine state: only participants in session can read
CREATE POLICY engine_state_participants ON auction_engine_state
  FOR SELECT USING (session_id IN (
    SELECT id FROM auction_sessions WHERE room_id IN (
      SELECT room_id FROM participants WHERE user_id = auth.uid()
    )
  ));
```

---

## 8. Data Retention & Archival

| Table | Retention | Archival Strategy |
|-------|-----------|-------------------|
| `auction_bids` | 7 years | Partition by `session_id` yearly |
| `auction_activity_log` | 3 years | Partition by `session_id` yearly |
| `gameplay_events` | 1 year | Partition by month, compress |
| `reconnection_tokens` | 24 hours | Auto-cleanup job (expired tokens) |
| `spectators` | 30 days post-auction | Soft delete, hard delete after 30d |
| `auction_engine_state` | Auction duration + 1h | Delete on session complete |

---

## 9. Schema Validation Checklist

- [ ] All 12 existing tables preserved with zero column removals
- [ ] All 4 existing enums preserved
- [ ] 2 new enums added (`participant_status_v2`, `spectator_status`)
- [ ] 3 new tables added (`spectators`, `reconnection_tokens`, `auction_engine_state`)
- [ ] 15+ new columns added to existing tables (all nullable/defaulted)
- [ ] Critical cascade deletes removed from `participants` FKs
- [ ] Indexes added for multiplayer query patterns
- [ ] RLS policies defined for new tables
- [ ] Migration order respects dependencies
- [ ] Single-player queries unaffected (verified via test suite)

---

## 10. TypeScript Types (Drizzle Inferred)

```typescript
// New types inferred from schema additions
type ParticipantStatusV2 = 
  | 'JOINED' | 'READY' | 'ACTIVE' 
  | 'DISCONNECTED' | 'LEFT' | 'KICKED' | 'AI_TAKEOVER';

type SpectatorStatus = 'ACTIVE' | 'LEFT';

interface Spectator {
  id: string;
  roomId: string;
  userId: string;
  participantId: string | null;
  status: SpectatorStatus;
  joinedAt: Date;
  leftAt: Date | null;
}

interface ReconnectionToken {
  id: string;
  participantId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

interface AuctionEngineState {
  id: string;
  sessionId: string;
  engineState: Record<string, unknown>;
  timerState: { remainingSeconds: number; hammerStage: number; expiresAt: string };
  aiState?: { nextActionAt: string; pendingFranchiseId: string; difficulty: string };
  hammerState?: { stage: number; franchiseId: string; countdownEndsAt: string };
  updatedAt: Date;
  createdAt: Date;
}
```

---

**Document Owner:** Database Engineering Team  
**Next Review:** Phase 1 Implementation Kickoff