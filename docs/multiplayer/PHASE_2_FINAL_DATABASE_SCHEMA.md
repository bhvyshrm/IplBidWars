# Phase 2 Final Database Schema

**Version:** 2.0  
**Date:** 2026-12-18  
**Status:** Production Ready — Design Complete  
**Scope:** Complete table inventory, column specifications, indexes, constraints, enums, and ER relationships for IPL Bid Wars multiplayer

---

## 1. Executive Summary

This document provides the complete, implementation-ready database schema for Phase 2 multiplayer. It merges the **existing production schema** (12 tables, 4 enums, 12 migrations) with the **Phase 1 proposed additions** (3 new tables, 2 new enums, 15+ new columns) into a single authoritative specification.

**Key Design Decisions:**
- All monetary values stored as **integer paise (INR)** — no floating point
- Idempotency keys on `auction_bids` for exactly-once bid processing
- Server-authoritative timers via `spotlight_ends_at` on `auction_sessions`
- Soft-delete friendly cascade strategy (participant deletion preserves bid history)
- Optimistic concurrency via `state_version` on `auction_sessions`

---

## 2. Enum Catalog (6 Total)

### 2.1 Existing Enums (4)

| Enum Name | Values | Used By |
|-----------|--------|---------|
| `room_status` | `waiting`, `starting`, `completed` | `rooms.status` |
| `player_role` | `Batter`, `Bowler`, `All-rounder`, `Wicketkeeper`, `Spinner` | `players.primary_role`, `unsold_players_log.primary_role` |
| `auction_player_status` | `upcoming`, `active`, `sold`, `unsold` | `players.auction_status`, `auction_players.status` |
| `auction_session_status` | `initializing`, `active`, `paused`, `set_completed`, `completed` | `auction_sessions.status` |

### 2.2 New Enums for Phase 2 (2)

```sql
-- Spectator connection state
CREATE TYPE spectator_status AS ENUM (
    'connected',     -- Actively watching, receiving realtime events
    'disconnected',  -- Graceful disconnect, can reconnect within TTL
    'expired'        -- Reconnection window elapsed, session terminated
);

-- Auction visibility for spectators
CREATE TYPE auction_visibility AS ENUM (
    'public',        -- Anyone with room code can spectate
    'participants_only',  -- Only joined participants + host
    'private'        -- Invite-only (future use)
);
```

---

## 3. Complete Table Inventory (15 Tables)

### 3.1 Core Room & Participant Tables (3)

#### `rooms` — Lobby Configuration
```sql
CREATE TABLE rooms (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code                   varchar(12) NOT NULL UNIQUE,
    name                   varchar(80) NOT NULL,
    host_participant_id    uuid REFERENCES participants(id) ON DELETE SET NULL,
    status                 room_status DEFAULT 'waiting' NOT NULL,
    max_participants       integer DEFAULT 10 NOT NULL,
    virtual_purse          integer DEFAULT 100 NOT NULL,          -- Display crores
    virtual_purse_inr      bigint DEFAULT 1000000000 NOT NULL,   -- Integer paise
    rules_version          varchar(64) DEFAULT 'ipl-rules-v1' NOT NULL,
    min_squad_size         integer DEFAULT 15 NOT NULL,
    max_squad_size         integer DEFAULT 25 NOT NULL,
    auction_timer_duration integer DEFAULT 15 NOT NULL,
    bid_increment          numeric(6,2) DEFAULT '0.10' NOT NULL,  -- Legacy display
    game_mode              varchar(24) DEFAULT 'multiplayer' NOT NULL,
    ai_difficulty          varchar(24),
    ai_opponent_count      integer DEFAULT 0 NOT NULL,
    auction_visibility     auction_visibility DEFAULT 'public' NOT NULL,  -- NEW
    created_at             timestamptz DEFAULT now() NOT NULL,
    updated_at             timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT rooms_max_participants_check CHECK (max_participants BETWEEN 2 AND 10),
    CONSTRAINT rooms_virtual_purse_check CHECK (virtual_purse BETWEEN 50 AND 300),
    CONSTRAINT rooms_virtual_purse_inr_check CHECK (virtual_purse_inr > 0),
    CONSTRAINT rooms_squad_bounds_check CHECK (
        min_squad_size >= 11 AND max_squad_size <= 30 AND min_squad_size < max_squad_size
    ),
    CONSTRAINT rooms_timer_check CHECK (auction_timer_duration BETWEEN 5 AND 120),
    CONSTRAINT rooms_game_mode_check CHECK (game_mode IN ('multiplayer', 'single_player')),
    CONSTRAINT rooms_ai_difficulty_check CHECK (
        ai_difficulty IS NULL OR ai_difficulty IN ('easy', 'medium', 'hard')
    ),
    CONSTRAINT rooms_ai_opponent_count_check CHECK (ai_opponent_count BETWEEN 0 AND 9)
);
```

**Indexes:**
```sql
CREATE UNIQUE INDEX rooms_code_unique_idx ON rooms(code);
CREATE INDEX rooms_status_idx ON rooms(status);
```

#### `participants` — Human & AI Players in Room
```sql
CREATE TABLE participants (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id                 uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    display_name            varchar(40) NOT NULL,
    normalized_display_name varchar(40) NOT NULL,
    selected_franchise      varchar(32),
    is_ready                boolean DEFAULT false NOT NULL,
    rules_acknowledged      boolean DEFAULT false NOT NULL,
    rules_acknowledged_at   timestamptz,
    acknowledged_rules_version varchar(64),
    is_host                 boolean DEFAULT false NOT NULL,
    is_online               boolean DEFAULT true NOT NULL,
    is_ai                   boolean DEFAULT false NOT NULL,
    ai_identifier           varchar(64),
    ai_difficulty           varchar(24),
    participant_status      varchar(24) DEFAULT 'active' NOT NULL,
    session_token_hash      varchar(128) NOT NULL,
    joined_at               timestamptz DEFAULT now() NOT NULL,
    last_seen_at            timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT participants_room_franchise_unique UNIQUE (room_id, selected_franchise),
    CONSTRAINT participants_room_name_unique UNIQUE (room_id, normalized_display_name)
);
```

**Indexes:**
```sql
CREATE INDEX participants_room_id_idx ON participants(room_id);
```

#### `spectators` — **NEW** Passive Watchers
```sql
CREATE TABLE spectators (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id                 uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    display_name            varchar(40) NOT NULL,
    normalized_display_name varchar(40) NOT NULL,
    session_token_hash      varchar(128) NOT NULL,
    status                  spectator_status DEFAULT 'connected' NOT NULL,
    reconnect_token         varchar(64) UNIQUE,              -- For reconnection
    reconnect_expires_at    timestamptz,                     -- TTL for reconnection
    joined_at               timestamptz DEFAULT now() NOT NULL,
    last_seen_at            timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT spectators_room_name_unique UNIQUE (room_id, normalized_display_name)
);
```

**Indexes:**
```sql
CREATE INDEX spectators_room_id_idx ON spectators(room_id);
CREATE INDEX spectators_reconnect_token_idx ON spectators(reconnect_token)
    WHERE reconnect_token IS NOT NULL;
CREATE INDEX spectators_status_idx ON spectators(status);
```

---

### 3.2 Player Catalog Tables (2)

#### `players` — Global Player Pool
```sql
CREATE TABLE players (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    player_code             varchar(24) UNIQUE,
    full_name               varchar(120) NOT NULL,
    normalized_name         varchar(120) NOT NULL UNIQUE,
    set_code                varchar(4) DEFAULT 'A' NOT NULL,
    set_category            varchar(80) DEFAULT 'Indian Batters' NOT NULL,
    player_tier             varchar(24) DEFAULT 'Indian' NOT NULL,
    nationality             varchar(80) NOT NULL,
    is_overseas             boolean DEFAULT false NOT NULL,
    age                     integer,
    primary_role            player_role NOT NULL,
    batting_style           varchar(80) NOT NULL,
    bowling_style           varchar(80),
    capped_status           varchar(20) DEFAULT 'Capped' NOT NULL,
    is_capped               boolean DEFAULT true NOT NULL,
    base_price              numeric(6,2) NOT NULL,            -- Display crores
    base_price_inr          integer DEFAULT 10000000 NOT NULL, -- Integer paise
    price_tier              varchar(40) DEFAULT 'Established' NOT NULL,
    pricing_reason          varchar(400) DEFAULT '' NOT NULL,
    auction_status          auction_player_status DEFAULT 'upcoming' NOT NULL,
    avatar_id               varchar(64) DEFAULT '' NOT NULL,
    avatar_config           jsonb,
    previous_franchise      varchar(80),
    profile_image_url       varchar(500),
    stats                   jsonb,
    auction_tier            varchar(24) DEFAULT 'REGULAR' NOT NULL,
    player_rating           integer DEFAULT 70 NOT NULL,
    reputation_score        integer DEFAULT 65 NOT NULL,
    batting_impact          integer DEFAULT 65 NOT NULL,
    bowling_impact          integer DEFAULT 65 NOT NULL,
    all_round_value         integer DEFAULT 55 NOT NULL,
    consistency_score       integer DEFAULT 68 NOT NULL,
    role_scarcity           integer DEFAULT 60 NOT NULL,
    expected_auction_value  numeric(6,2) DEFAULT '1.00' NOT NULL,
    minimum_competitive_value numeric(6,2) DEFAULT '0.50' NOT NULL,
    maximum_competitive_value numeric(6,2) DEFAULT '3.00' NOT NULL,
    is_available            boolean DEFAULT true NOT NULL,
    created_at              timestamptz DEFAULT now() NOT NULL,
    updated_at              timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT players_base_price_positive_check CHECK (base_price > 0),
    CONSTRAINT players_base_price_inr_positive_check CHECK (base_price_inr > 0),
    CONSTRAINT players_age_range_check CHECK (age IS NULL OR age BETWEEN 14 AND 55)
);
```

**Indexes:**
```sql
CREATE UNIQUE INDEX players_normalized_name_unique_idx ON players(normalized_name);
CREATE UNIQUE INDEX players_player_code_unique_idx ON players(player_code);
CREATE INDEX players_set_code_idx ON players(set_code);
CREATE INDEX players_player_tier_idx ON players(player_tier);
CREATE INDEX players_capped_status_idx ON players(capped_status);
CREATE INDEX players_primary_role_idx ON players(primary_role);
CREATE INDEX players_nationality_idx ON players(nationality);
CREATE INDEX players_is_available_idx ON players(is_available);
CREATE INDEX players_base_price_idx ON players(base_price);
CREATE INDEX players_auction_tier_idx ON players(auction_tier);
```

#### `auction_players` — Session-Scoped Player Lots
```sql
CREATE TABLE auction_players (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    player_id               uuid NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
    sequence_number         integer NOT NULL,
    base_price              numeric(6,2) NOT NULL,
    base_price_inr          bigint DEFAULT 10000000 NOT NULL,
    status                  auction_player_status DEFAULT 'upcoming' NOT NULL,
    final_selling_price     numeric(6,2),
    final_selling_price_inr bigint,
    winning_franchise_id    varchar(32),
    created_at              timestamptz DEFAULT now() NOT NULL,
    updated_at              timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT auction_players_session_player_unique UNIQUE (auction_session_id, player_id),
    CONSTRAINT auction_players_session_seq_unique UNIQUE (auction_session_id, sequence_number),
    CONSTRAINT auction_players_seq_positive_check CHECK (sequence_number >= 1),
    CONSTRAINT auction_players_base_price_positive_check CHECK (base_price > 0),
    CONSTRAINT auction_players_selling_price_check CHECK (
        final_selling_price IS NULL OR final_selling_price >= base_price
    )
);
```

**Indexes:**
```sql
CREATE INDEX auction_players_session_status_idx ON auction_players(auction_session_id, status);
```

---

### 3.3 Auction Session Tables (4)

#### `auction_sessions` — Core Auction State Machine
```sql
CREATE TABLE auction_sessions (
    id                          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    room_id                     uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
    status                      auction_session_status DEFAULT 'initializing' NOT NULL,
    current_set_code            varchar(4),
    current_lot_sequence        integer DEFAULT 1 NOT NULL,
    total_players               integer NOT NULL,
    initial_purse               integer NOT NULL,                -- Display crores
    initial_purse_inr           bigint DEFAULT 1000000000 NOT NULL, -- Integer paise
    rules_version               varchar(64) DEFAULT 'ipl-rules-v1' NOT NULL,
    min_squad_size              integer NOT NULL,
    max_squad_size              integer NOT NULL,
    auction_timer_duration      integer NOT NULL,
    bid_increment               numeric(6,2) NOT NULL,           -- Legacy display
    current_bid                 numeric(6,2),
    current_bid_inr             bigint,
    previous_bid                numeric(6,2),
    previous_bid_inr            bigint,
    leading_franchise_id        varchar(32),
    leading_participant_id      uuid REFERENCES participants(id) ON DELETE SET NULL,
    passed_franchise_ids        jsonb DEFAULT '[]' NOT NULL,
    started_by_participant_id   uuid REFERENCES participants(id) ON DELETE SET NULL,
    game_mode                   varchar(24) DEFAULT 'multiplayer' NOT NULL,
    ai_difficulty               varchar(24),
    human_participant_id        uuid REFERENCES participants(id) ON DELETE SET NULL,
    human_franchise_id          varchar(32),
    state_version               integer DEFAULT 1 NOT NULL,      -- Optimistic locking
    next_ai_action_at           timestamptz,
    ai_pending_franchise_id     varchar(32),
    timer_expires_at            timestamptz,                     -- Server-authoritative timer
    intro_phase                 varchar(24) DEFAULT 'none' NOT NULL,
    intro_pool_type             varchar(24),
    intro_pool_code             varchar(16),
    intro_countdown_ends_at     timestamptz,
    ai_strategy_state           jsonb,
    started_at                  timestamptz DEFAULT now() NOT NULL,
    completed_at                timestamptz,
    created_at                  timestamptz DEFAULT now() NOT NULL,
    updated_at                  timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT auction_sessions_room_unique UNIQUE (room_id),
    CONSTRAINT auction_sessions_total_players_check CHECK (total_players > 0),
    CONSTRAINT auction_sessions_lot_seq_check CHECK (current_lot_sequence >= 1)
);
```

**Indexes:**
```sql
CREATE INDEX auction_sessions_status_idx ON auction_sessions(status);
```

#### `auction_set_orders` — Set Sequencing Control
```sql
CREATE TABLE auction_set_orders (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    set_code                varchar(4) NOT NULL,
    randomized_player_ids   jsonb NOT NULL,                    -- Array of player UUIDs
    current_position        integer DEFAULT 0 NOT NULL,
    status                  varchar(20) DEFAULT 'active' NOT NULL,
    initialized_at          timestamptz DEFAULT now() NOT NULL,
    completed_at            timestamptz,

    CONSTRAINT auction_set_orders_session_set_unique UNIQUE (auction_session_id, set_code),
    CONSTRAINT auction_set_orders_pos_check CHECK (current_position >= 0)
);
```

**Indexes:**
```sql
CREATE INDEX auction_set_orders_session_idx ON auction_set_orders(auction_session_id);
```

#### `auction_franchise_states` — Per-Franchise Auction State
```sql
CREATE TABLE auction_franchise_states (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    franchise_id            varchar(32) NOT NULL,
    participant_id          uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    initial_purse           numeric(8,2) NOT NULL,
    initial_purse_inr       bigint DEFAULT 1000000000 NOT NULL,
    remaining_purse         numeric(8,2) NOT NULL,
    remaining_purse_inr     bigint DEFAULT 1000000000 NOT NULL,
    spent_inr               bigint DEFAULT 0 NOT NULL,
    players_purchased       integer DEFAULT 0 NOT NULL,
    remaining_squad_slots   integer NOT NULL,
    is_ai                   boolean DEFAULT false NOT NULL,
    ai_identifier           varchar(64),
    ai_difficulty           varchar(24),
    participant_status      varchar(24) DEFAULT 'active' NOT NULL,
    created_at              timestamptz DEFAULT now() NOT NULL,
    updated_at              timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT auction_franchise_states_session_franchise_unique UNIQUE (auction_session_id, franchise_id),
    CONSTRAINT auction_franchise_states_session_participant_unique UNIQUE (auction_session_id, participant_id),
    CONSTRAINT auction_franchise_purse_check CHECK (
        initial_purse > 0 AND remaining_purse >= 0 AND remaining_purse <= initial_purse
    ),
    CONSTRAINT auction_franchise_purse_inr_check CHECK (
        initial_purse_inr > 0 
        AND remaining_purse_inr >= 0 
        AND remaining_purse_inr <= initial_purse_inr 
        AND spent_inr >= 0 
        AND remaining_purse_inr + spent_inr = initial_purse_inr
    ),
    CONSTRAINT auction_franchise_slots_check CHECK (
        players_purchased >= 0 AND remaining_squad_slots >= 0
    )
);
```

**Indexes:**
```sql
CREATE INDEX auction_franchise_states_session_idx ON auction_franchise_states(auction_session_id);
```

#### `auction_engine_state` — **NEW** Server-Authoritative Engine Snapshots
```sql
CREATE TABLE auction_engine_state (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    state_version           integer NOT NULL,                     -- Matches auction_sessions.state_version
    engine_state            jsonb NOT NULL,                       -- Full engine snapshot
    current_player_id       uuid REFERENCES players(id) ON DELETE SET NULL,
    current_lot_sequence    integer NOT NULL,
    timer_ends_at           timestamptz NOT NULL,                 -- Absolute deadline
    hammer_stage            integer DEFAULT 0 NOT NULL,           -- 0=normal, 1=5s, 2=2.5s, 3=1s
    leading_bid_inr         bigint,
    leading_franchise_id    varchar(32),
    leading_participant_id  uuid REFERENCES participants(id) ON DELETE SET NULL,
    passed_franchise_ids    jsonb DEFAULT '[]' NOT NULL,
    created_at              timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT auction_engine_state_session_version_unique UNIQUE (auction_session_id, state_version)
);
```

**Indexes:**
```sql
CREATE INDEX auction_engine_state_session_idx ON auction_engine_state(auction_session_id);
CREATE INDEX auction_engine_state_timer_idx ON auction_engine_state(timer_ends_at)
    WHERE timer_ends_at > now();
```

---

### 3.4 Transactional & Audit Tables (4)

#### `auction_bids` — Immutable Bid Ledger
```sql
CREATE TABLE auction_bids (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    auction_player_id       uuid NOT NULL REFERENCES auction_players(id) ON DELETE CASCADE,
    player_id               uuid NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
    franchise_id            varchar(32) NOT NULL,
    participant_id          uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    bid_amount              numeric(6,2) NOT NULL,
    bid_amount_inr          bigint NOT NULL,
    previous_bid_amount     numeric(6,2),
    sequence_in_lot         integer NOT NULL,
    idempotency_key         varchar(64) NOT NULL,                -- NEW: Client-generated UUID
    created_at              timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT auction_bids_lot_seq_unique UNIQUE (auction_player_id, sequence_in_lot),
    CONSTRAINT auction_bids_idempotency_unique UNIQUE (auction_session_id, idempotency_key)
);
```

**Indexes:**
```sql
CREATE INDEX auction_bids_session_idx ON auction_bids(auction_session_id);
```

#### `unsold_players_log` — Unsold Player Audit Trail
```sql
CREATE TABLE unsold_players_log (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    player_id               uuid NOT NULL REFERENCES players(id) ON DELETE RESTRICT,
    player_code             varchar(24) NOT NULL,
    player_name             varchar(120) NOT NULL,
    original_set            varchar(4) NOT NULL,
    nationality             varchar(80) NOT NULL,
    primary_role            player_role NOT NULL,
    player_status           varchar(20) NOT NULL,
    base_price              numeric(6,2) NOT NULL,
    base_price_inr          integer NOT NULL,
    auction_remarks         varchar(300) NOT NULL,
    created_at              timestamptz DEFAULT now() NOT NULL,

    CONSTRAINT unsold_players_log_session_player_unique UNIQUE (auction_session_id, player_id)
);
```

**Indexes:**
```sql
CREATE INDEX unsold_players_log_session_idx ON unsold_players_log(auction_session_id);
```

#### `auction_activity_log` — Human-Readable Event Stream
```sql
CREATE TABLE auction_activity_log (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    auction_session_id      uuid NOT NULL REFERENCES auction_sessions(id) ON DELETE CASCADE,
    event_type              varchar(32) NOT NULL,
    player_id               uuid REFERENCES players(id) ON DELETE SET NULL,
    player_name             varchar(120),
    franchise_id            varchar(32),
    participant_id          uuid REFERENCES participants(id) ON DELETE SET NULL,
    actor_name              varchar(80),
    is_ai                   boolean DEFAULT false NOT NULL,
    previous_amount         numeric(6,2),
    amount                  numeric(6,2),
    sequence_in_lot         integer,
    message                 varchar(400) NOT NULL,
    metadata                jsonb,
    created_at              timestamptz DEFAULT now() NOT NULL
);
```

**Indexes:**
```sql
CREATE INDEX auction_activity_log_session_idx ON auction_activity_log(auction_session_id, created_at);
```

#### `reconnection_tokens` — **NEW** Secure Reconnection
```sql
CREATE TABLE reconnection_tokens (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    participant_id          uuid NOT NULL REFERENCES participants(id) ON DELETE CASCADE,
    auction_session_id      uuid REFERENCES auction_sessions(id) ON DELETE SET NULL,
    token_hash              varchar(128) NOT NULL UNIQUE,         -- SHA-256 of client token
    token_type              varchar(20) NOT NULL,                 -- 'participant' | 'spectator'
    expires_at              timestamptz NOT NULL,
    used_at                 timestamptz,
    created_at              timestamptz DEFAULT now() NOT NULL
);
```

**Indexes:**
```sql
CREATE INDEX reconnection_tokens_participant_idx ON reconnection_tokens(participant_id);
CREATE INDEX reconnection_tokens_session_idx ON reconnection_tokens(auction_session_id);
CREATE INDEX reconnection_tokens_expires_idx ON reconnection_tokens(expires_at)
    WHERE used_at IS NULL;
```

---

### 3.5 Analytics Tables (2)

#### `gameplay_events` — Telemetry Events
```sql
CREATE TABLE gameplay_events (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_type              varchar(48) NOT NULL,
    game_mode               varchar(24),
    ai_difficulty           varchar(16),
    ai_opponent_count       integer,
    room_id                 uuid REFERENCES rooms(id) ON DELETE SET NULL,
    auction_session_id      uuid REFERENCES auction_sessions(id) ON DELETE SET NULL,
    severity                varchar(16) DEFAULT 'info' NOT NULL,
    message                 varchar(300) NOT NULL,
    metadata                jsonb,
    created_at              timestamptz DEFAULT now() NOT NULL
);
```

**Indexes:**
```sql
CREATE INDEX gameplay_events_type_created_idx ON gameplay_events(event_type, created_at);
CREATE INDEX gameplay_events_severity_idx ON gameplay_events(severity, created_at);
```

#### `user_feedback` — User-Submitted Feedback
```sql
CREATE TABLE user_feedback (
    id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category                varchar(32) NOT NULL,
    description             text NOT NULL,
    room_code               varchar(12),
    game_mode               varchar(24),
    status                  varchar(24) DEFAULT 'new' NOT NULL,
    created_at              timestamptz DEFAULT now() NOT NULL
);
```

**Indexes:**
```sql
CREATE INDEX user_feedback_status_created_idx ON user_feedback(status, created_at);
```

---

## 4. Entity Relationship Diagram

```
┌─────────────┐       ┌──────────────────┐       ┌────────────────────┐
│   rooms     │◄──────│  participants    │──────►│auction_franchise_  │
│             │       │                  │       │states              │
│ PK id       │       │ PK id            │       │ PK id              │
│ UK code     │       │ FK room_id ──────┼───────┼FK auction_session_id│
│ UK host_pid │       │ UK (room, franchise)  │FK participant_id ───┘
└──────┬──────┘       │ UK (room, name)  │       └────────────────────┘
       │              └────────┬─────────┘
       │                       │
       │                       │                    ┌────────────────────┐
       │                       │                    │  spectators  (NEW) │
       │                       │                    │ PK id              │
       │                       └───────────────────►│ FK room_id         │
       │                                            │ UK (room, name)    │
       │                                            │ UK reconnect_token │
       └────────────────────────────────────────────┘
                            │
                            ▼
                    ┌───────────────────┐
                    │ auction_sessions  │
                    │ PK id             │
                    │ UK room_id        │
                    │ FK room_id ───────┘
                    │ state_version (optimistic lock)
                    │ timer_expires_at (server timer)
                    └─────────┬─────────┘
                              │
         ┌────────────────────┼────────────────────┐
         │                    │                    │
         ▼                    ▼                    ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│ auction_players │ │ auction_set_    │ │auction_engine_  │
│ PK id           │ │ orders          │ │state (NEW)      │
│ FK session_id   │ │ PK id           │ │ PK id           │
│ FK player_id    │ │ FK session_id   │ │ FK session_id   │
│ UK (session,    │ │ UK (session,    │ │ UK (session,    │
│  player)        │ │  set_code)      │ │  version)       │
│ UK (session,    │ └────────┬────────┘ └─────────────────┘
│  seq)           │          │
└────────┬────────┘          │
         │                   │
         │         ┌─────────┴─────────┐
         │         │                   │
         ▼         ▼                   ▼
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│  auction_bids   │ │unsold_players_  │ │auction_activity_│
│ PK id           │ │log              │ │log              │
│ FK session_id   │ │ PK id           │ │ PK id           │
│ FK player_id    │ │ FK session_id   │ │ FK session_id   │
│ FK auction_     │ │ FK player_id    │ │ (denormalized   │
│  player_id      │ │ UK (session,    │ │  for read perf) │
│ UK (lot, seq)   │ │  player)        │ └─────────────────┘
│ UK (session,    │ └─────────────────┘
│  idempotency)   │
│ idempotency_key │
└─────────────────┘

┌─────────────────┐
│  players (global)│
│ PK id           │
│ UK normalized_  │
│  name           │
│ UK player_code  │
└────────┬────────┘
         │
         │ (referenced by)
         ▼
┌─────────────────┐
│reconnection_    │
│tokens (NEW)     │
│ PK id           │
│ FK participant_ │
│  id             │
│ FK session_id   │
│ UK token_hash   │
└─────────────────┘
```

---

## 5. Column Specifications Quick Reference

| Table | Column | Type | Nullable | Default | Notes |
|-------|--------|------|----------|---------|-------|
| `rooms` | `auction_visibility` | `auction_visibility` | NO | `'public'` | NEW enum |
| `spectators` | (all) | — | — | — | NEW table |
| `auction_sessions` | `state_version` | `integer` | NO | `1` | Optimistic lock |
| `auction_sessions` | `timer_expires_at` | `timestamptz` | YES | — | Server timer |
| `auction_engine_state` | (all) | — | — | — | NEW table |
| `auction_bids` | `idempotency_key` | `varchar(64)` | NO | — | NEW, UK per session |
| `reconnection_tokens` | (all) | — | — | — | NEW table |

---

## 6. Critical Constraints Summary

### 6.1 Purse Integrity (Enforced at DB Level)
```sql
-- auction_franchise_states: remaining + spent = initial (always in paise)
remaining_purse_inr + spent_inr = initial_purse_inr
remaining_purse_inr >= 0
remaining_purse_inr <= initial_purse_inr
```

### 6.2 Bid Ordering & Uniqueness
```sql
-- One bid per sequence number per lot
UNIQUE (auction_player_id, sequence_in_lot)

-- Exactly-once processing per client action
UNIQUE (auction_session_id, idempotency_key)
```

### 6.3 Set & Player Sequencing
```sql
-- One position per set per session
UNIQUE (auction_session_id, set_code)  -- auction_set_orders

-- One sequence number per player per session
UNIQUE (auction_session_id, sequence_number)  -- auction_players

-- One player per session
UNIQUE (auction_session_id, player_id)  -- auction_players
```

### 6.4 Cascade Delete Safety
| Parent Table | Child Table | On Delete | Rationale |
|--------------|-------------|-----------|-----------|
| `rooms` | `participants` | `CASCADE` | Room deletion removes all participants |
| `rooms` | `spectators` | `CASCADE` | Spectators tied to room lifecycle |
| `rooms` | `auction_sessions` | `CASCADE` | Session cannot exist without room |
| `participants` | `auction_franchise_states` | `CASCADE` | Franchise state tied to participant |
| `participants` | `reconnection_tokens` | `CASCADE` | Tokens tied to participant |
| `auction_sessions` | `auction_players` | `CASCADE` | Session-scoped players |
| `auction_sessions` | `auction_bids` | `CASCADE` | Session-scoped bids |
| `auction_sessions` | `auction_engine_state` | `CASCADE` | Engine state tied to session |
| `auction_sessions` | `unsold_players_log` | `CASCADE` | Log tied to session |
| `auction_sessions` | `auction_activity_log` | `CASCADE` | Log tied to session |
| `auction_sessions` | `auction_set_orders` | `CASCADE` | Ordering tied to session |
| `auction_sessions` | `auction_franchise_states` | `CASCADE` | Franchise state tied to session |
| `auction_players` | `auction_bids` | `CASCADE` | Bids tied to lot |
| `players` | `auction_players` | `RESTRICT` | Global players never deleted |
| `players` | `unsold_players_log` | `RESTRICT` | Audit trail preserved |

---

## 7. Phase 2 Migration Delta Summary

| Category | Count | Details |
|----------|-------|---------|
| **New Tables** | 3 | `spectators`, `auction_engine_state`, `reconnection_tokens` |
| **New Enums** | 2 | `spectator_status`, `auction_visibility` |
| **New Columns** | 17 | See `PHASE_2_MIGRATION_PLAN.md` for ordered list |
| **Modified Columns** | 3 | Type widening, default updates |
| **New Indexes** | 12 | Covering reconnection, timer queries, spectator lookups |
| **New Constraints** | 8 | Idempotency, purse integrity, cascade safety |

---

**Document Owner:** Database Engineering  
**Review Cadence:** Pre-deployment schema review required  
**Next Step:** `PHASE_2_MIGRATION_PLAN.md` for deployment sequence