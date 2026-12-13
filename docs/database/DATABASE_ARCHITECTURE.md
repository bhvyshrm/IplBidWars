# IPL Bid Wars — Target PostgreSQL Database Architecture

**Engine:** Neon PostgreSQL 18+  
**ORM / Schema Source:** Drizzle ORM (`src/db/schema.ts`)  
**Migration Strategy:** Versioned append-only SQL migrations (`drizzle/`)

---

## Architecture Overview & Principles

1. **Single Source of Truth:** PostgreSQL owns all persistent auction, purse, squad, player, bid, and telemetry state. Neither Vercel serverless functions nor the Socket.IO server hold unpersisted financial or ownership truth.
2. **Exact Monetary Accounting:** Monetary amounts are stored in exact integer rupees (`bigint` `*_inr` columns, e.g., `₹100 Cr = 1,000,000,000`) alongside display `numeric` crore columns, enforced by database `CHECK` constraints (`remaining_purse_inr + spent_inr = initial_purse_inr`).
3. **Concurrency & Idempotency:** Active auction mutations run inside PostgreSQL transactions with row-level locking (`FOR UPDATE`), `state_version` optimistic concurrency checks, and unique sequence indexes (`(auction_player_id, sequence_in_lot)`).
4. **Incremental Evolution:** Existing 12 tables and 4 enums remain intact; proposed future tables are introduced only via additive migrations as features require them.

### Existing vs. Proposed Entities Summary

| Status | Entities |
|---|---|
| **Existing (Implemented in `src/db/schema.ts`)** | `rooms`, `participants`, `players`, `auction_sessions`, `auction_players`, `auction_franchise_states`, `auction_bids`, `unsold_players_log`, `auction_set_orders`, `auction_activity_log`, `gameplay_events`, `user_feedback` |
| **Proposed Future (Additive Extensions)** | `franchises` (reference table replacing/backing TS catalog), `auction_sets` (reference metadata for A–P & O), `player_statistics` (normalized multi-season/career stats if querying/filtering beyond `players.stats` JSONB), `franchise_squad_players` (explicit squad roster projection if multi-season retention/trading is added), `ai_decision_logs` (if structured AI telemetry outgrows `auction_activity_log.metadata`) |

---

## Domain 1: Identity and Participants

- **Purpose:** Manage room-scoped human managers, AI opponents, guest session authentication, host privileges, presence, and pre-auction readiness.
- **Main Entities:**
  - **Existing:** `participants` (`id`, `room_id`, `display_name`, `normalized_display_name`, `selected_franchise`, `is_ready`, `rules_acknowledged`, `rules_acknowledged_at`, `acknowledged_rules_version`, `is_host`, `is_online`, `is_ai`, `ai_identifier`, `ai_difficulty`, `participant_status`, `session_token_hash`, `joined_at`, `last_seen_at`).
  - **Proposed Future:** `users` (optional persistent account profile if OAuth/email login is ever added beyond guest tokens, linked via nullable `participants.user_id`).
- **Relationships:**
  - `participants.room_id` -> `rooms.id` (`ON DELETE CASCADE`).
  - Referenced by `auction_sessions.started_by_participant_id`, `auction_sessions.human_participant_id` (`ON DELETE SET NULL`), `auction_franchise_states.participant_id`, `auction_bids.participant_id` (`ON DELETE CASCADE`).
- **Important Constraints:**
  - `UNIQUE (room_id, selected_franchise)` prevents two managers from claiming the same franchise in a room.
  - `UNIQUE (room_id, normalized_display_name)` prevents duplicate display names in a room.
  - Raw guest session tokens are never stored; only SHA-256 `session_token_hash` is persisted.
- **Expected Indexes:**
  - `participants_room_id_idx` (`room_id`)
  - `participants_room_franchise_unique_idx` (`room_id`, `selected_franchise`)
  - `participants_room_name_unique_idx` (`room_id`, `normalized_display_name`)
- **Data Ownership:** Room lifecycle & authentication service (`room-service.ts`, `single-player-service.ts`, `guest-session.ts`).
- **Future Expansion Requirements:** Optional persistent user accounts (`users` table or Neon Auth) for cross-device history, career win/loss records, and saved single-player campaigns without breaking room-scoped guest play.

---

## Domain 2: Players and Cricket Statistics

- **Purpose:** Store the authoritative 300+ cricket player catalog, auction set assignments, base prices, nationality/capped classification, deterministic avatars, and cricket performance statistics.
- **Main Entities:**
  - **Existing:** `players` (`id`, `player_code`, `full_name`, `normalized_name`, `set_code`, `set_category`, `player_tier`, `nationality`, `is_overseas`, `age`, `primary_role`, `batting_style`, `bowling_style`, `capped_status`, `is_capped`, `base_price`, `base_price_inr`, `price_tier`, `pricing_reason`, `auction_status`, `avatar_id`, `avatar_config` JSONB, `previous_franchise`, `profile_image_url`, `stats` JSONB, `is_available`, `created_at`, `updated_at`).
  - **Proposed Future:** `player_statistics` (normalized per-format/per-season batting, bowling, and fielding metrics keyed by `(player_id, format, season)` if SQL-level leaderboards or season-filtered valuation queries are introduced).
- **Relationships:**
  - `players` (`1`) -> `auction_players` (`N`) (`ON DELETE RESTRICT` to preserve historical auction integrity).
  - `players` (`1`) -> `auction_bids` (`N`) (`ON DELETE RESTRICT`).
  - `players` (`1`) -> `unsold_players_log` (`N`) (`ON DELETE RESTRICT`).
- **Important Constraints:**
  - `player_role` enum (`'Batter'`, `'Bowler'`, `'All-rounder'`, `'Wicketkeeper'`, `'Spinner'`).
  - `UNIQUE (normalized_name)` and `UNIQUE (player_code)`.
  - `CHECK (base_price > 0)`, `CHECK (base_price_inr > 0)`, `CHECK (age IS NULL OR (age >= 14 AND age <= 55))`.
- **Expected Indexes:**
  - Existing: `players_set_code_idx`, `players_player_tier_idx`, `players_capped_status_idx`, `players_primary_role_idx`, `players_nationality_idx`, `players_is_available_idx`, `players_base_price_idx`.
  - Future (if catalog scales to 1,000+ players): GIN index on `stats` JSONB or dedicated indexes on `player_statistics (player_id, season)`.
- **Data Ownership:** Catalog & seed management (`player-service.ts`, `seed-players.ts`, `/admin/players`).
- **Future Expansion Requirements:** Expanding beyond 300 players, licensed seasonal statistics updates, player availability flags per auction pool edition/year, and private object-storage portrait URLs.

---

## Domain 3: Franchises

- **Purpose:** Represent the 10 IPL-inspired franchises, their canonical IDs, branding metadata, and per-session AI personality mappings.
- **Main Entities:**
  - **Existing:** Canonical 10-franchise catalog in `src/lib/franchises.ts` (`csk`, `dc`, `gt`, `kkr`, `lsg`, `mi`, `pbks`, `rr`, `rcb`, `srh`), referenced via `varchar(32)` IDs on `participants.selected_franchise`, `auction_franchise_states.franchise_id`, `auction_players.winning_franchise_id`, `auction_sessions.leading_franchise_id`, `auction_sessions.human_franchise_id`, `auction_bids.franchise_id`, and `auction_activity_log.franchise_id`.
  - **Proposed Future:** `franchises` reference table (`id` PK, `short_name`, `name`, `city`, `home_ground`, `primary_color`, `secondary_color`, `personality_profile_key`, `is_active`) to enable foreign-key enforcement (`REFERENCES franchises(id)`) and database-driven franchise configuration.
- **Relationships:**
  - Currently logical string ID references across `participants`, `auction_franchise_states`, `auction_bids`, `auction_players`.
  - Future: `1:N` FK from `franchises.id` to `participants.selected_franchise` and `auction_franchise_states.franchise_id`.
- **Important Constraints:**
  - Validated in application/Zod against `VALID_FRANCHISE_IDS` (10 canonical IDs).
  - Future DB `FK` + `CHECK` constraint enforcing canonical franchise IDs at the storage layer.
- **Expected Indexes:**
  - `franchises` PK on `id`, unique index on `short_name`.
- **Data Ownership:** `src/lib/franchises.ts` (application catalog today); `franchises` table if promoted to DB.
- **Future Expansion Requirements:** Custom user-created franchises, season-specific team rosters/retentions, or franchise-level historical performance stats.

---

## Domain 4: Auction Configuration

- **Purpose:** Define auction rules, purse defaults, squad size bounds, bid increment tiers, timer settings, and official player sets (`A`–`P` plus dynamic unsold Set `O`).
- **Main Entities:**
  - **Existing:**
    - Room-level rules snapshot in `rooms` (`virtual_purse`, `virtual_purse_inr`, `rules_version`, `min_squad_size`, `max_squad_size`, `auction_timer_duration`, `bid_increment`, `game_mode`, `ai_difficulty`, `ai_opponent_count`) and copied into `auction_sessions` at start (`initial_purse`, `initial_purse_inr`, `rules_version`, `min_squad_size`, `max_squad_size`, `auction_timer_duration`, `bid_increment`).
    - Set metadata in `src/lib/auction-rules.ts` (`OFFICIAL_AUCTION_SETS`: Sets `A`–`P` + dynamic `O`) and materialized per-session lot sequence in `auction_set_orders` (`set_code`, `randomized_player_ids`, `current_position`, `status`).
  - **Proposed Future:** `auction_sets` table (`code` PK, `name`, `category`, `player_tier`, `primary_role`, `required_count`, `display_order`, `is_dynamic`) if set definitions need to be editable by admins or versioned per auction edition.
- **Relationships:**
  - `auction_set_orders.auction_session_id` -> `auction_sessions.id` (`ON DELETE CASCADE`).
  - `rooms` -> `auction_sessions` (`1:1` rules snapshot lock at auction start).
- **Important Constraints:**
  - `rooms_max_participants_check` (`2..10`), `rooms_virtual_purse_check` (`50..300`), `rooms_squad_bounds_check` (`min >= 11`, `max <= 30`, `min < max`), `rooms_timer_check` (`5..120`), `rooms_game_mode_check`, `rooms_ai_difficulty_check`, `rooms_ai_opponent_count_check` (`0..9`).
  - `UNIQUE (auction_session_id, set_code)` and `CHECK (current_position >= 0)` on `auction_set_orders`.
- **Expected Indexes:**
  - `rooms_code_unique_idx`, `rooms_status_idx`
  - `auction_set_orders_session_set_unique_idx`, `auction_set_orders_session_idx`
- **Data Ownership:** `auction-rules.ts`, `room-service.ts`, `set-service.ts`.
- **Future Expansion Requirements:** Versioned rule presets (e.g., Mega Auction vs Mini Auction, RTM cards, retained players before auction).

---

## Domain 5: Auction Sessions

- **Purpose:** Orchestrate the lifecycle and real-time recoverable state of each multiplayer or single-player auction, including current lot, leading bid, passed franchises, optimistic version, and timer/AI scheduling.
- **Main Entities:**
  - **Existing:**
    - `rooms` (pre-auction lobby & session container, `room_status` enum: `'waiting'`, `'starting'`, `'completed'`).
    - `auction_sessions` (`id`, `room_id`, `status` enum `'initializing' | 'active' | 'paused' | 'set_completed' | 'completed'`, `current_set_code`, `current_lot_sequence`, `total_players`, `current_bid`, `current_bid_inr`, `previous_bid`, `previous_bid_inr`, `leading_franchise_id`, `leading_participant_id`, `passed_franchise_ids`, `game_mode`, `ai_difficulty`, `human_participant_id`, `human_franchise_id`, `state_version`, `next_ai_action_at`, `ai_pending_franchise_id`, `timer_expires_at`, `started_at`, `completed_at`).
    - `auction_players` (session-specific lot queue & outcome: `sequence_number`, `base_price`, `base_price_inr`, `status`, `final_selling_price`, `final_selling_price_inr`, `winning_franchise_id`).
    - `unsold_players_log` (dynamic Set `O` pool per session).
- **Relationships:**
  - `rooms` (`1`) <-> `auction_sessions` (`1`) (`ON DELETE CASCADE`).
  - `auction_sessions` (`1`) -> `auction_players` (`N`), `auction_set_orders` (`N`), `unsold_players_log` (`N`).
- **Important Constraints:**
  - `UNIQUE (room_id)` on `auction_sessions` ensures one active/historical session per room.
  - `UNIQUE (auction_session_id, player_id)` and `UNIQUE (auction_session_id, sequence_number)` on `auction_players`.
  - `UNIQUE (auction_session_id, player_id)` on `unsold_players_log`.
  - `CHECK (total_players > 0)`, `CHECK (current_lot_sequence >= 1)`.
  - `CHECK (final_selling_price IS NULL OR final_selling_price >= base_price)`.
- **Expected Indexes:**
  - `auction_sessions_room_id_unique_idx`, `auction_sessions_status_idx`
  - `auction_players_session_status_idx` (`auction_session_id`, `status`)
  - `unsold_players_log_session_idx` (`auction_session_id`)
- **Data Ownership:** `auction-service.ts`, `single-player-service.ts`.
- **Future Expansion Requirements:** Session recovery snapshots (`state_version` already supports deterministic recovery), multi-round accelerated auction stages, and multi-session tournament series (`tournament_id` FK on `rooms`/`auction_sessions`).

---

## Domain 6: Bidding and Transactions

- **Purpose:** Maintain an immutable, strictly ordered, race-safe audit ledger of every bid placed during every lot.
- **Main Entities:**
  - **Existing:** `auction_bids` (`id`, `auction_session_id`, `auction_player_id`, `player_id`, `franchise_id`, `participant_id`, `bid_amount`, `bid_amount_inr`, `previous_bid_amount`, `sequence_in_lot`, `created_at`).
- **Relationships:**
  - `auction_bids.auction_session_id` -> `auction_sessions.id` (`ON DELETE CASCADE`).
  - `auction_bids.auction_player_id` -> `auction_players.id` (`ON DELETE CASCADE`).
  - `auction_bids.player_id` -> `players.id` (`ON DELETE RESTRICT`).
  - `auction_bids.participant_id` -> `participants.id` (`ON DELETE CASCADE`).
- **Important Constraints:**
  - `UNIQUE (auction_player_id, sequence_in_lot)` guarantees at the database level that two concurrent requests cannot record the same bid sequence on a lot.
  - Bids are append-only; row-level `FOR UPDATE` locking on `auction_sessions` + `auction_franchise_states` serializes competing bids.
- **Expected Indexes:**
  - `auction_bids_lot_seq_unique_idx` (`auction_player_id`, `sequence_in_lot`)
  - `auction_bids_session_idx` (`auction_session_id`)
  - Optional future index: `(auction_session_id, franchise_id, created_at)` for per-franchise bid history queries.
- **Data Ownership:** `auction-service.ts` (`placeBidInSession`).
- **Future Expansion Requirements:** Right-to-Match (RTM) bid events (`bid_type` column on `auction_bids`) if RTM mechanics are added later.

---

## Domain 7: Squad Management

- **Purpose:** Track each franchise's remaining purse, total spent, purchased player count, remaining squad slots, and purchased roster composition.
- **Main Entities:**
  - **Existing:**
    - `auction_franchise_states` (`id`, `auction_session_id`, `franchise_id`, `participant_id`, `initial_purse`, `initial_purse_inr`, `remaining_purse`, `remaining_purse_inr`, `spent_inr`, `players_purchased`, `remaining_squad_slots`, `is_ai`, `ai_identifier`, `ai_difficulty`, `participant_status`).
    - Purchased squad members are currently derived from `auction_players` where `status = 'sold'` and `winning_franchise_id = <franchiseId>`.
  - **Proposed Future:** `franchise_squad_players` (only needed if pre-auction retained players, trades, or injury replacements exist outside `auction_players` lots).
- **Relationships:**
  - `auction_franchise_states.auction_session_id` -> `auction_sessions.id` (`ON DELETE CASCADE`).
  - `auction_franchise_states.participant_id` -> `participants.id` (`ON DELETE CASCADE`).
- **Important Constraints:**
  - `UNIQUE (auction_session_id, franchise_id)` and `UNIQUE (auction_session_id, participant_id)`.
  - `auction_franchise_purse_check`: `initial_purse > 0 AND remaining_purse >= 0 AND remaining_purse <= initial_purse`.
  - `auction_franchise_purse_inr_check`: `remaining_purse_inr + spent_inr = initial_purse_inr` (strict conservation of purse).
  - `auction_franchise_slots_check`: `players_purchased >= 0 AND remaining_squad_slots >= 0`.
- **Expected Indexes:**
  - `auction_franchise_states_session_idx`, `auction_franchise_states_session_franchise_unique_idx`, `auction_franchise_states_session_participant_unique_idx`.
  - `auction_players_session_status_idx` supports fast sold-squad lookups.
- **Data Ownership:** `auction-service.ts`, `SquadAnalysisService`.
- **Future Expansion Requirements:** Overseas slot count materialization (`overseas_purchased` column with `CHECK <= 8`), retained player allocations, and post-auction playing XI builder.

---

## Domain 8: AI Decision-Making

- **Purpose:** Persist AI franchise assignments, difficulty tiers, scheduled AI turn timing, and explainable AI bid/pass reasoning without duplicating the deterministic decision engine.
- **Main Entities:**
  - **Existing:**
    - `rooms.ai_difficulty`, `rooms.ai_opponent_count`
    - `participants.is_ai`, `participants.ai_identifier`, `participants.ai_difficulty`
    - `auction_sessions.ai_difficulty`, `auction_sessions.next_ai_action_at`, `auction_sessions.ai_pending_franchise_id`
    - `auction_franchise_states.is_ai`, `auction_franchise_states.ai_identifier`, `auction_franchise_states.ai_difficulty`
    - `auction_activity_log.metadata` (`AuctionActivityMetadata` JSONB storing `personalityId`, `personalityVersion`, `evaluationVersion`, `difficulty`, `qualityScore`, `franchiseValueScore`, `maxWillingnessCrores`, `budgetReserveCrores`, `scarcityScore`, `roleNeedScore`, `reasonCode`, `reasons`)
  - **Proposed Future:** `ai_decision_logs` (dedicated relational table if large-scale AI calibration analytics or replay benchmarks are needed without scanning `auction_activity_log`).
- **Relationships:**
  - Scoped to `auction_sessions` and `participants` / `auction_franchise_states`.
- **Important Constraints:**
  - `rooms_ai_difficulty_check`: `ai_difficulty IS NULL OR ai_difficulty IN ('easy', 'medium', 'hard')`.
  - `rooms_ai_opponent_count_check`: `0..9`.
- **Expected Indexes:**
  - Existing: `auction_activity_log_session_idx` (`auction_session_id`, `created_at`).
  - Future (if `ai_decision_logs` added): `(auction_session_id, franchise_id, created_at)` and `(difficulty, reason_code)`.
- **Data Ownership:** `ai-auction-service.ts` and `src/lib/ai/*`.
- **Future Expansion Requirements:** Per-franchise configurable AI difficulty overrides, post-auction AI trade/strategy grading, and evaluation version benchmarking.

---

## Domain 9: Gameplay Events and Activity Logs

- **Purpose:** Separate player-facing auction activity feeds from privacy-conscious operational/error telemetry for debugging, session recovery auditing, and admin operations.
- **Main Entities:**
  - **Existing:**
    - `auction_activity_log` (`id`, `auction_session_id`, `event_type`, `player_id`, `player_name`, `franchise_id`, `participant_id`, `actor_name`, `is_ai`, `previous_amount`, `amount`, `sequence_in_lot`, `message`, `metadata` JSONB, `created_at`).
    - `gameplay_events` (`id`, `event_type`, `game_mode`, `ai_difficulty`, `ai_opponent_count`, `room_id`, `auction_session_id`, `severity`, `message`, `metadata` JSONB, `created_at`).
- **Relationships:**
  - `auction_activity_log.auction_session_id` -> `auction_sessions.id` (`ON DELETE CASCADE`).
  - `gameplay_events.room_id` -> `rooms.id` (`ON DELETE SET NULL`); `gameplay_events.auction_session_id` -> `auction_sessions.id` (`ON DELETE SET NULL`) so telemetry survives room cleanup.
- **Important Constraints:**
  - Strict PII/secret exclusion: zero session tokens, passwords, connection strings, emails, or client IPs are stored in `gameplay_events` or `auction_activity_log`.
- **Expected Indexes:**
  - `auction_activity_log_session_idx` (`auction_session_id`, `created_at`)
  - `gameplay_events_type_created_idx` (`event_type`, `created_at`)
  - `gameplay_events_severity_idx` (`severity`, `created_at`)
- **Data Ownership:** `auction-service.ts` (activity feed) and `operations-service.ts` (`recordGameplayEventSafe`).
- **Future Expansion Requirements:** Retention/archival policy (e.g., pruning old `gameplay_events` beyond 90 days) and structured `session_recovered` diagnostics.

---

## Domain 10: Feedback and Analytics

- **Purpose:** Collect user bug reports and product suggestions, support admin triage workflows, and enable operational health/funnel analytics.
- **Main Entities:**
  - **Existing:**
    - `user_feedback` (`id`, `category`, `description`, `room_code`, `game_mode`, `status`, `created_at`).
    - Aggregate operational views computed in `operations-service.ts` (`getAdminOperationsOverview`) from `rooms`, `auction_sessions`, `auction_players`, `gameplay_events`, and `user_feedback`.
  - **Proposed Future:** `auction_session_summaries` (materialized post-auction summary row per completed session if historical leaderboards/analytics grow large enough that aggregating across all `auction_players` rows becomes expensive).
- **Relationships:**
  - `user_feedback` is intentionally decoupled from `rooms.id` FK (`room_code` stored as normalized string) so feedback remains intact even if a room is deleted.
- **Important Constraints:**
  - Validated via Zod (`FeedbackCategory`, `FeedbackStatus`: `'new' | 'reviewed' | 'resolved'`).
  - Protected triage mutations (`PATCH /api/admin/ops`) require authenticated admin session (`ADMIN_ACCESS_KEY`).
- **Expected Indexes:**
  - `user_feedback_status_created_idx` (`status`, `created_at`)
- **Data Ownership:** `operations-service.ts`, `/api/feedback`, `/api/admin/ops`, `/admin/ops`.
- **Future Expansion Requirements:** Aggregated daily/weekly metrics rollups, user-submitted diagnostic session links, and exportable post-auction summary records.
