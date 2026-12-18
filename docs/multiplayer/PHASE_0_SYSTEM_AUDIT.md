# IPL Bid Wars — Phase 0 Read-Only Technical System Audit (Multiplayer Readiness)

**Repository:** `bhvyshrm/IplBidWars`  
**Audit Scope:** Complete read-only audit of project structure, database schema & migrations, auction engine, authentication/rooms, realtime infrastructure, and production deployment safety.  
**Constraint:** Read-only inspection only. Zero modifications to existing single-player or application code, zero migrations executed, zero database writes, zero secrets exposed.

---

## A. Existing Architecture

### 1. Technology Stack & Runtime Topology
- **Web Application & API:** Next.js `15.5.29` (App Router), React `19.1.0`, TypeScript `5`, Tailwind CSS `v4` (`@tailwindcss/postcss`), Zod `4.6.7`. Configured in `vercel.json` (`"framework": "nextjs"`) and `next.config.ts` (`serverExternalPackages: ['ws', '@neon/config', 'jiti']`).
- **Database & ORM:** Neon PostgreSQL (`@neondatabase/serverless` `^1.2.1`) via Drizzle ORM (`drizzle-orm` `^0.45.4`, `drizzle-kit` `^0.31.11`). Uses pooled HTTP fetch for single non-transactional queries (`neonConfig.poolQueryViaFetch = true`) and WebSocket `Pool` (`max: 5`) for transactional workloads (`src/db/index.ts`), wrapped in cold-start wake-up & retry logic (`src/lib/db/resilience.ts`).
- **Object Storage:** Optional S3-compatible Neon Storage (`@aws-sdk/client-s3`, `@aws-sdk/s3-request-presigner`) configured in `neon.ts` (`uploads` bucket, `private`) and `src/lib/storage/neon-storage.ts`.
- **Realtime Server (Partially Built / Unwired in Production Env):** Standalone Node.js Socket.IO `4.8.4` server (`server/index.ts`, `server/create-socket-server.ts`) managing `room:<roomId>` channels, in-memory `AuctionEngineManager` (`src/lib/realtime/auction-engine.ts`), and an HTTP `/internal/emit` webhook bridge (`src/lib/realtime/internal-emit.ts`).
- **Testing:** Vitest `3.2.7` with in-memory `@electric-sql/pglite` (`tests/helpers/test-db.ts`, `fileParallelism: false`).

### 2. Complete Source Directory Classification

#### App Routes (`src/app/**/page.tsx`)
| Route | File | Classification | Notes |
|---|---|---|---|
| `/` | `src/app/page.tsx` | Shared Entry | Offers "Play Against Computer" (`/single-player`), "Play With Friends" (`SetupRoomModal` / `/rooms?tab=join`), and "Solo Practice Demo" (`/auction/demo`). |
| `/single-player` | `src/app/single-player/page.tsx` | Single-Player Only | Setup wizard: franchise, 1/3/5/9 AI opponents, Easy/Medium/Hard difficulty. |
| `/single-player/[code]` | `src/app/single-player/[code]/page.tsx` | Single-Player Only | Renders `<LiveAuctionControlRoom initialRoomCode={code} mode="single-player" />`. |
| `/rooms` | `src/app/rooms/page.tsx` | Multiplayer Only | Create Room & Join Room tabs (`createRoomApi`, `joinRoomApi`). |
| `/rooms/create` | `src/app/rooms/create/page.tsx` | Multiplayer Only | Redirects to `/rooms?tab=create`. |
| `/rooms/join` | `src/app/rooms/join/page.tsx` | Multiplayer Only | Redirects to `/rooms?tab=join`. |
| `/lobby/[roomId]` | `src/app/lobby/[roomId]/page.tsx` | Multiplayer Only | Pre-auction waiting lobby, franchise picker, rules ack, ready toggle, host pre-flight panel, Socket.IO sync. |
| `/lobby/[roomId]/franchise` | `src/app/lobby/[roomId]/franchise/page.tsx` | Multiplayer Only | Redirects to `/lobby/[roomId]?tab=franchises`. |
| `/auction/[roomId]` | `src/app/auction/[roomId]/page.tsx` | Multiplayer Only (with SP fallback) | Renders `<LiveAuctionControlRoom initialRoomCode={roomId} mode="live" />`; auto-detects `gameMode === 'single_player'` if loaded with a solo code. |
| `/auction/demo` | `src/app/auction/demo/page.tsx` | Demo / Practice Only | Pure client-side demo using `buildInitialDemoAuction`. |
| `/sets` | `src/app/sets/page.tsx` | Shared | Read-only browser for Sets A–P & Set O; optionally merges live room state via `?room=CODE`. |
| `/admin/ops` | `src/app/admin/ops/page.tsx` | Operations | Protected ops dashboard (`ADMIN_ACCESS_KEY`). |
| `/admin/players` | `src/app/admin/players/page.tsx` | Operations | Protected 300-player catalog management. |
| `/dashboard`, `/results`, `/squad` | `src/app/dashboard/page.tsx`, `src/app/results/page.tsx`, `src/app/squad/page.tsx` | Legacy / Mock UI | Hardcoded mock data (`INITIAL_FRANCHISES`, `MOCK_SQUAD_PLAYERS`); not wired to PostgreSQL sessions. |

#### API Endpoints (`src/app/api/**/route.ts`)
- **Multiplayer Room & Lobby APIs (`src/app/api/rooms/**`):**
  - `POST /api/rooms` — Create multiplayer room, set `ipl_room_<CODE>` HttpOnly cookie, return `{ room, currentParticipantId, socketToken }`.
  - `POST /api/rooms/join` — Join (or cookie-rejoin) waiting room, emit `participant:joined` via `emitInternalRoomEvent`.
  - `GET /api/rooms/[code]` — Fetch room snapshot, `currentParticipantId` (if cookie valid), fresh `socketToken`, `eligiblePlayerCount`.
  - `GET /api/rooms/[code]/socket-token` — Mint a fresh 2h HMAC `socketToken` for authenticated participants.
  - `PATCH /api/rooms/[code]/franchise` — Claim/change franchise in waiting lobby + `emitInternalRoomEvent('franchise:updated')`.
  - `PATCH /api/rooms/[code]/ready` — Toggle ready flag (requires franchise + current rules ack) + `emitInternalRoomEvent('ready:updated')`.
  - `PATCH /api/rooms/[code]/rules-ack` — Acknowledge rules version + `emitInternalRoomEvent('rules:acknowledged')`.
  - `PATCH /api/rooms/[code]/settings` — Host-only room settings update + `emitInternalRoomEvent('room:settings_updated')`.
  - `DELETE /api/rooms/[code]/participants/[participantId]` — Host-only participant removal (waiting status only) + `emitInternalRoomEvent('participant:removed')`.
  - `POST /api/rooms/[code]/leave` — Leave room (promotes next host or deletes room if empty) + `emitInternalRoomEvent('participant:left')`.
  - `POST /api/rooms/[code]/start` — Host-only start auction (requires `>=2` participants, all franchises unique, all rules acked, all ready) + `emitInternalRoomEvent('room:starting')`.
  - `GET /api/rooms/[code]/auction` — Fetch `PublicAuctionSessionSnapshot` (auto-reconciles expired 5s pool intro countdowns).
  - `POST /api/rooms/[code]/auction/enter-set` — Host-only enter set + `emitInternalRoomEvent('auction:state')`.
  - `POST /api/rooms/[code]/auction/pool-intro/start` — Host-only start 5s pool intro countdown + `emitInternalRoomEvent('auction:state')`.
  - `POST /api/rooms/[code]/auction/pool-intro/complete` — Complete elapsed 5s pool intro countdown + `emitInternalRoomEvent('auction:state')`.
  - **Missing from `/api/rooms/[code]/auction/*`:** No REST routes exist for `bid`, `pass`, `next`, `pause`, `reauction`, or `resolve`.
- **Single-Player APIs (`src/app/api/single-player/**`):**
  - `POST /api/single-player/sessions` — Create single-player room + human + N AI participants + initialized `auction_sessions`.
  - `GET /api/single-player/[code]` — Load session state (reconciles expired pool intro countdowns & expired lot timers).
  - `POST /api/single-player/[code]/bid` — Single-transaction human bid fast-path (`placeSinglePlayerBidByCode`) supporting `compact` delta responses & `requestId` idempotency.
  - `POST /api/single-player/[code]/pass` — Human pass (`passLotInSession`).
  - `POST /api/single-player/[code]/resolve` — Resolve expired/hammer-dropped lot (`resolveCurrentLotInSession`).
  - `POST /api/single-player/[code]/next` — Host advance to next player (`advanceNextPlayerInSession`).
  - `POST /api/single-player/[code]/ai-tick` — Process at most one pending AI turn (`processPendingAiTurnInSession`).
  - `POST /api/single-player/[code]/pause` — Pause/resume (`setPausedInSession`).
  - `POST /api/single-player/[code]/reauction` — Re-auction unsold player (`reauctionLotInSession`).
  - `POST /api/single-player/[code]/enter-set` — Enter set (`enterSetInSession`).
  - `POST /api/single-player/[code]/pool-intro/start` & `complete` — Pool intro briefing/countdown transitions.
- **Shared / Catalog / Operations APIs:**
  - `GET/POST /api/players`, `GET/PATCH /api/players/[id]`
  - `GET /api/sets`, `GET /api/sets/[setCode]`
  - `GET /api/health`
  - `POST /api/feedback`
  - `GET/POST/DELETE /api/admin/session`, `GET/PATCH /api/admin/ops`
  - `POST /api/storage/upload`, `GET/DELETE /api/storage/objects`

#### Strictly Single-Player Code
- `src/lib/ai/*` (all 19 files: `ai-config.ts`, `ai-scheduler.ts`, `ai-types.ts`, `bid-eligibility.ts`, `bid-strategy-service.ts`, `budget-planning-service.ts`, `decision-engine.ts`, `decision-explanation-service.ts`, `franchise-hints.ts`, `franchise-personalities.ts`, `franchise-valuation-service.ts`, `player-data-service.ts`, `player-evaluation-service.ts`, `player-scarcity-service.ts`, `role-requirement-service.ts`, `session-strategy.ts`, `squad-analysis-service.ts`, `stat-normalization-service.ts`)
- `src/lib/services/single-player-service.ts`
- `src/lib/services/ai-auction-service.ts`
- `src/lib/api/single-player-client.ts`
- `src/lib/validation/single-player.ts`
- `src/app/single-player/page.tsx`, `src/app/single-player/[code]/page.tsx`
- `src/app/api/single-player/**`
- `src/components/auction/SoloAiInsightPanel.tsx`
- `soloInsight` computation inside `buildSessionSnapshot()` and `syncSinglePlayerAiScheduleInTx()`, `placeSinglePlayerBidByCode()` in `src/lib/services/auction-service.ts`

#### Existing Multiplayer-Specific Code
- `server/index.ts`, `server/create-socket-server.ts`, `server/tsconfig.json`
- `src/lib/realtime/auction-engine.ts`, `src/lib/realtime/events.ts`, `src/lib/realtime/internal-emit.ts`, `src/lib/realtime/use-room-socket.ts`
- `src/lib/services/room-service.ts` (all lobby mutations, host promotion, `verifyParticipantMembershipById`, `setParticipantPresence`, `startAuction`)
- `src/lib/api/rooms-client.ts`, `src/lib/validation/rooms.ts`
- `src/app/rooms/**`, `src/app/lobby/**`, `src/app/auction/[roomId]/page.tsx`, `src/app/api/rooms/**`
- `src/components/lobby/HostPreAuctionPanel.tsx`, `PreAuctionRulesScreen.tsx`, `RoomSettingsModal.tsx`
- `src/components/game/GameModals.tsx` (`SetupRoomModal`)

---

## B. Complete Existing Database Schema

Verified 1:1 between `src/db/schema.ts` and `drizzle/0000`–`0011`.

### PostgreSQL Enums (`public`)
1. `room_status`: `'waiting' | 'starting' | 'completed'`
2. `player_role`: `'Batter' | 'Bowler' | 'All-rounder' | 'Wicketkeeper' | 'Spinner'` (`'Spinner'` added in `0002`)
3. `auction_session_status`: `'initializing' | 'active' | 'paused' | 'set_completed' | 'completed'` (`'set_completed'` added in `0003`)
4. `auction_player_status`: `'upcoming' | 'active' | 'sold' | 'unsold'`

### Tables

#### 1. `rooms`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:**
  - `code` (`varchar(12)`, not null)
  - `name` (`varchar(80)`, not null)
  - `host_participant_id` (`uuid`, nullable — *application-managed, no SQL FK constraint to avoid circular dependency with `participants`*)
  - `status` (`room_status`, not null, default `'waiting'`)
  - `max_participants` (`integer`, not null, default `10`)
  - `virtual_purse` (`integer`, not null, default `100` — updated from `120` in `0004`)
  - `virtual_purse_inr` (`bigint`, not null, default `1000000000`)
  - `rules_version` (`varchar(64)`, not null, default `'ipl-rules-v1'`)
  - `min_squad_size` (`integer`, not null, default `15`)
  - `max_squad_size` (`integer`, not null, default `25`)
  - `auction_timer_duration` (`integer`, not null, default `15`)
  - `bid_increment` (`numeric(6,2)`, not null, default `'0.10'` — updated from `'0.50'` in `0002`)
  - `game_mode` (`varchar(24)`, not null, default `'multiplayer'`)
  - `ai_difficulty` (`varchar(24)`, nullable)
  - `ai_opponent_count` (`integer`, not null, default `0`)
  - `created_at` (`timestamptz`, not null, default `now()`)
  - `updated_at` (`timestamptz`, not null, default `now()`)
- **Indexes & Uniques:** `rooms_code_unique_idx` UNIQUE (`code`), `rooms_status_idx` (`status`).
- **Check Constraints:**
  - `rooms_max_participants_check`: `max_participants >= 2 AND max_participants <= 10`
  - `rooms_virtual_purse_check`: `virtual_purse >= 50 AND virtual_purse <= 300`
  - `rooms_virtual_purse_inr_check`: `virtual_purse_inr > 0`
  - `rooms_squad_bounds_check`: `min_squad_size >= 11 AND max_squad_size <= 30 AND min_squad_size < max_squad_size`
  - `rooms_timer_check`: `auction_timer_duration >= 5 AND auction_timer_duration <= 120`
  - `rooms_game_mode_check`: `game_mode IN ('multiplayer', 'single_player')`
  - `rooms_ai_difficulty_check`: `ai_difficulty IS NULL OR ai_difficulty IN ('easy', 'medium', 'hard')`
  - `rooms_ai_opponent_count_check`: `ai_opponent_count >= 0 AND ai_opponent_count <= 9`
- **Relationships:** 1:N `participants`, 1:1 `auction_sessions`.

#### 2. `participants`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:**
  - `room_id` (`uuid`, not null, FK -> `rooms.id` `ON DELETE CASCADE`)
  - `display_name` (`varchar(40)`, not null)
  - `normalized_display_name` (`varchar(40)`, not null)
  - `selected_franchise` (`varchar(32)`, nullable)
  - `is_ready` (`boolean`, not null, default `false`)
  - `rules_acknowledged` (`boolean`, not null, default `false`)
  - `rules_acknowledged_at` (`timestamptz`, nullable)
  - `acknowledged_rules_version` (`varchar(64)`, nullable)
  - `is_host` (`boolean`, not null, default `false`)
  - `is_online` (`boolean`, not null, default `true`)
  - `is_ai` (`boolean`, not null, default `false`)
  - `ai_identifier` (`varchar(64)`, nullable)
  - `ai_difficulty` (`varchar(24)`, nullable)
  - `participant_status` (`varchar(24)`, not null, default `'active'`)
  - `session_token_hash` (`varchar(128)`, not null)
  - `joined_at` (`timestamptz`, not null, default `now()`)
  - `last_seen_at` (`timestamptz`, not null, default `now()`)
- **Indexes & Uniques:**
  - `participants_room_id_idx` (`room_id`)
  - `participants_room_franchise_unique_idx` UNIQUE (`room_id`, `selected_franchise`) — allows multiple `NULL`s in Postgres (`NULLS DISTINCT`), prevents duplicate franchise claims per room.
  - `participants_room_name_unique_idx` UNIQUE (`room_id`, `normalized_display_name`)

#### 3. `players` (Master 300-player catalog)
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `player_code` (`varchar(24)`, nullable), `full_name` (`varchar(120)`, not null), `normalized_name` (`varchar(120)`, not null), `set_code` (`varchar(4)`, not null, default `'A'`), `set_category` (`varchar(80)`, not null, default `'Indian Batters'`), `player_tier` (`varchar(24)`, not null, default `'Indian'`), `nationality` (`varchar(80)`, not null), `is_overseas` (`boolean`, not null, default `false`), `age` (`integer`, nullable), `primary_role` (`player_role`, not null), `batting_style` (`varchar(80)`, not null), `bowling_style` (`varchar(80)`, nullable), `capped_status` (`varchar(20)`, not null, default `'Capped'`), `is_capped` (`boolean`, not null, default `true`), `base_price` (`numeric(6,2)`, not null), `base_price_inr` (`integer`, not null, default `10000000`), `price_tier` (`varchar(40)`, not null, default `'Established'`), `pricing_reason` (`varchar(400)`, not null, default `''`), `auction_status` (`auction_player_status`, not null, default `'upcoming'`), `avatar_id` (`varchar(64)`, not null, default `''`), `avatar_config` (`jsonb`, nullable), `previous_franchise` (`varchar(80)`, nullable), `profile_image_url` (`varchar(500)`, nullable), `stats` (`jsonb`, nullable), `auction_tier` (`varchar(24)`, not null, default `'REGULAR'`), `player_rating` (`integer`, not null, default `70`), `reputation_score` (`integer`, not null, default `65`), `batting_impact` (`integer`, not null, default `65`), `bowling_impact` (`integer`, not null, default `65`), `all_round_value` (`integer`, not null, default `55`), `consistency_score` (`integer`, not null, default `68`), `role_scarcity` (`integer`, not null, default `60`), `expected_auction_value` (`numeric(6,2)`, not null, default `'1.00'`), `minimum_competitive_value` (`numeric(6,2)`, not null, default `'0.50'`), `maximum_competitive_value` (`numeric(6,2)`, not null, default `'3.00'`), `is_available` (`boolean`, not null, default `true`), `created_at` (`timestamptz`, not null, default `now()`), `updated_at` (`timestamptz`, not null, default `now()`).
- **Indexes & Uniques:** `players_normalized_name_unique_idx` UNIQUE (`normalized_name`), `players_player_code_unique_idx` UNIQUE (`player_code`), plus non-unique indexes on `set_code`, `player_tier`, `capped_status`, `primary_role`, `nationality`, `is_available`, `base_price`, `auction_tier`.
- **Check Constraints:** `players_base_price_positive_check` (`base_price > 0`), `players_base_price_inr_positive_check` (`base_price_inr > 0`), `players_age_range_check` (`age IS NULL OR (age >= 14 AND age <= 55)`).

#### 4. `auction_sessions`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:**
  - `room_id` (`uuid`, not null, FK -> `rooms.id` `ON DELETE CASCADE`)
  - `status` (`auction_session_status`, not null, default `'initializing'`)
  - `current_set_code` (`varchar(4)`, nullable)
  - `current_lot_sequence` (`integer`, not null, default `1`)
  - `total_players` (`integer`, not null)
  - `initial_purse` (`integer`, not null)
  - `initial_purse_inr` (`bigint`, not null, default `1000000000`)
  - `rules_version` (`varchar(64)`, not null, default `'ipl-rules-v1'`)
  - `min_squad_size` (`integer`, not null)
  - `max_squad_size` (`integer`, not null)
  - `auction_timer_duration` (`integer`, not null)
  - `bid_increment` (`numeric(6,2)`, not null)
  - `current_bid` (`numeric(6,2)`, nullable)
  - `current_bid_inr` (`bigint`, nullable)
  - `previous_bid` (`numeric(6,2)`, nullable)
  - `previous_bid_inr` (`bigint`, nullable)
  - `leading_franchise_id` (`varchar(32)`, nullable)
  - `leading_participant_id` (`uuid`, nullable — *no SQL FK*)
  - `passed_franchise_ids` (`jsonb`, not null, default `'[]'::jsonb`)
  - `started_by_participant_id` (`uuid`, nullable, FK -> `participants.id` `ON DELETE SET NULL`)
  - `game_mode` (`varchar(24)`, not null, default `'multiplayer'`)
  - `ai_difficulty` (`varchar(24)`, nullable)
  - `human_participant_id` (`uuid`, nullable, FK -> `participants.id` `ON DELETE SET NULL`)
  - `human_franchise_id` (`varchar(32)`, nullable)
  - `state_version` (`integer`, not null, default `1`)
  - `next_ai_action_at` (`timestamptz`, nullable)
  - `ai_pending_franchise_id` (`varchar(32)`, nullable)
  - `timer_expires_at` (`timestamptz`, nullable)
  - `intro_phase` (`varchar(24)`, not null, default `'none'`)
  - `intro_pool_type` (`varchar(24)`, nullable)
  - `intro_pool_code` (`varchar(16)`, nullable)
  - `intro_countdown_ends_at` (`timestamptz`, nullable)
  - `ai_strategy_state` (`jsonb`, nullable)
  - `started_at`, `created_at`, `updated_at` (`timestamptz`, not null, default `now()`)
  - `completed_at` (`timestamptz`, nullable)
- **Indexes & Uniques:** `auction_sessions_room_id_unique_idx` UNIQUE (`room_id`), `auction_sessions_status_idx` (`status`).
- **Check Constraints:** `auction_sessions_total_players_check` (`total_players > 0`), `auction_sessions_lot_seq_check` (`current_lot_sequence >= 1`).

#### 5. `auction_players`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `auction_session_id` (`uuid`, not null, FK -> `auction_sessions.id` `ON DELETE CASCADE`), `player_id` (`uuid`, not null, FK -> `players.id` `ON DELETE RESTRICT`), `sequence_number` (`integer`, not null), `base_price` (`numeric(6,2)`, not null), `base_price_inr` (`bigint`, not null, default `10000000`), `status` (`auction_player_status`, not null, default `'upcoming'`), `final_selling_price` (`numeric(6,2)`, nullable), `final_selling_price_inr` (`bigint`, nullable), `winning_franchise_id` (`varchar(32)`, nullable), `created_at`, `updated_at` (`timestamptz`, not null, default `now()`).
- **Indexes & Uniques:** `auction_players_session_player_unique_idx` UNIQUE (`auction_session_id`, `player_id`), `auction_players_session_seq_unique_idx` UNIQUE (`auction_session_id`, `sequence_number`), `auction_players_session_status_idx` (`auction_session_id`, `status`).
- **Check Constraints:** `sequence_number >= 1`, `base_price > 0`, `final_selling_price IS NULL OR final_selling_price >= base_price`.

#### 6. `auction_franchise_states`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `auction_session_id` (`uuid`, not null, FK -> `auction_sessions.id` `ON DELETE CASCADE`), `franchise_id` (`varchar(32)`, not null), `participant_id` (`uuid`, not null, FK -> `participants.id` `ON DELETE CASCADE`), `initial_purse` (`numeric(8,2)`, not null), `initial_purse_inr` (`bigint`, not null, default `1000000000`), `remaining_purse` (`numeric(8,2)`, not null), `remaining_purse_inr` (`bigint`, not null, default `1000000000`), `spent_inr` (`bigint`, not null, default `0`), `players_purchased` (`integer`, not null, default `0`), `remaining_squad_slots` (`integer`, not null), `is_ai` (`boolean`, not null, default `false`), `ai_identifier` (`varchar(64)`, nullable), `ai_difficulty` (`varchar(24)`, nullable), `participant_status` (`varchar(24)`, not null, default `'active'`), `created_at`, `updated_at` (`timestamptz`, not null, default `now()`).
- **Indexes & Uniques:** `auction_franchise_states_session_franchise_unique_idx` UNIQUE (`auction_session_id`, `franchise_id`), `auction_franchise_states_session_participant_unique_idx` UNIQUE (`auction_session_id`, `participant_id`), `auction_franchise_states_session_idx` (`auction_session_id`).
- **Check Constraints:** `auction_franchise_purse_check` (`initial_purse > 0 AND remaining_purse >= 0 AND remaining_purse <= initial_purse`), `auction_franchise_purse_inr_check` (`initial_purse_inr > 0 AND remaining_purse_inr >= 0 AND remaining_purse_inr <= initial_purse_inr AND spent_inr >= 0 AND remaining_purse_inr + spent_inr = initial_purse_inr`), `auction_franchise_slots_check` (`players_purchased >= 0 AND remaining_squad_slots >= 0`).

#### 7. `auction_bids`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `auction_session_id` (`uuid`, not null, FK -> `auction_sessions.id` `ON DELETE CASCADE`), `auction_player_id` (`uuid`, not null, FK -> `auction_players.id` `ON DELETE CASCADE`), `player_id` (`uuid`, not null, FK -> `players.id` `ON DELETE RESTRICT`), `franchise_id` (`varchar(32)`, not null), `participant_id` (`uuid`, not null, FK -> `participants.id` `ON DELETE CASCADE`), `bid_amount` (`numeric(6,2)`, not null), `bid_amount_inr` (`bigint`, not null — widened from `integer` in `0004`), `previous_bid_amount` (`numeric(6,2)`, nullable), `sequence_in_lot` (`integer`, not null), `created_at` (`timestamptz`, not null, default `now()`).
- **Indexes & Uniques:** `auction_bids_lot_seq_unique_idx` UNIQUE (`auction_player_id`, `sequence_in_lot`), `auction_bids_session_idx` (`auction_session_id`).

#### 8. `unsold_players_log` (Set O)
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `auction_session_id` (`uuid`, not null, FK -> `auction_sessions.id` `ON DELETE CASCADE`), `player_id` (`uuid`, not null, FK -> `players.id` `ON DELETE RESTRICT`), `player_code` (`varchar(24)`, not null), `player_name` (`varchar(120)`, not null), `original_set` (`varchar(4)`, not null), `nationality` (`varchar(80)`, not null), `primary_role` (`player_role`, not null), `player_status` (`varchar(20)`, not null), `base_price` (`numeric(6,2)`, not null), `base_price_inr` (`integer`, not null), `auction_remarks` (`varchar(300)`, not null), `created_at` (`timestamptz`, not null, default `now()`).
- **Indexes & Uniques:** `unsold_players_log_session_player_unique_idx` UNIQUE (`auction_session_id`, `player_id`), `unsold_players_log_session_idx` (`auction_session_id`).

#### 9. `auction_set_orders`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `auction_session_id` (`uuid`, not null, FK -> `auction_sessions.id` `ON DELETE CASCADE`), `set_code` (`varchar(4)`, not null), `randomized_player_ids` (`jsonb`, not null — *currently stores sequential ordered player UUIDs*), `current_position` (`integer`, not null, default `0`), `status` (`varchar(20)`, not null, default `'active'`), `initialized_at` (`timestamptz`, not null, default `now()`), `completed_at` (`timestamptz`, nullable).
- **Indexes & Uniques:** `auction_set_orders_session_set_unique_idx` UNIQUE (`auction_session_id`, `set_code`), `auction_set_orders_session_idx` (`auction_session_id`).
- **Check Constraints:** `auction_set_orders_pos_check` (`current_position >= 0`).

#### 10. `auction_activity_log`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `auction_session_id` (`uuid`, not null, FK -> `auction_sessions.id` `ON DELETE CASCADE`), `event_type` (`varchar(32)`, not null), `player_id` (`uuid`, nullable, FK -> `players.id` `ON DELETE SET NULL`), `player_name` (`varchar(120)`, nullable), `franchise_id` (`varchar(32)`, nullable), `participant_id` (`uuid`, nullable, FK -> `participants.id` `ON DELETE SET NULL`), `actor_name` (`varchar(80)`, nullable), `is_ai` (`boolean`, not null, default `false`), `previous_amount` (`numeric(6,2)`, nullable), `amount` (`numeric(6,2)`, nullable), `sequence_in_lot` (`integer`, nullable), `message` (`varchar(400)`, not null), `metadata` (`jsonb`, nullable), `created_at` (`timestamptz`, not null, default `now()`).
- **Indexes:** `auction_activity_log_session_idx` (`auction_session_id`, `created_at`).

#### 11. `gameplay_events`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `event_type` (`varchar(48)`, not null), `game_mode` (`varchar(24)`, nullable), `ai_difficulty` (`varchar(16)`, nullable), `ai_opponent_count` (`integer`, nullable), `room_id` (`uuid`, nullable, FK -> `rooms.id` `ON DELETE SET NULL`), `auction_session_id` (`uuid`, nullable, FK -> `auction_sessions.id` `ON DELETE SET NULL`), `severity` (`varchar(16)`, not null, default `'info'`), `message` (`varchar(300)`, not null), `metadata` (`jsonb`, nullable), `created_at` (`timestamptz`, not null, default `now()`).
- **Indexes:** `gameplay_events_type_created_idx` (`event_type`, `created_at`), `gameplay_events_severity_idx` (`severity`, `created_at`).

#### 12. `user_feedback`
- **Primary Key:** `id` (`uuid`, default `gen_random_uuid()`, not null)
- **Columns:** `category` (`varchar(32)`, not null), `description` (`text`, not null), `room_code` (`varchar(12)`, nullable), `game_mode` (`varchar(24)`, nullable), `status` (`varchar(24)`, not null, default `'new'`), `created_at` (`timestamptz`, not null, default `now()`).
- **Indexes:** `user_feedback_status_created_idx` (`status`, `created_at`).

### Table Suitability Assessment for Multiplayer
- **Ready as-is:** `players`, `auction_bids`, `unsold_players_log`, `auction_set_orders`, `auction_activity_log`, `gameplay_events`, `user_feedback`.
- **Usable with small extensions / fixes:**
  - `rooms`: Already supports `game_mode = 'multiplayer'`, `max_participants`, `rules_version`, `auction_timer_duration`. Lacks optional room privacy/password/invite-lock controls if needed later, and lacks host-disconnect grace/auto-transfer metadata.
  - `participants`: Already supports `is_host`, `is_online`, `last_seen_at`, `rules_acknowledged`, `selected_franchise`, `session_token_hash`, `participant_status`. Needs `ON DELETE CASCADE` protection in `leaveRoom()` (don't delete rows mid-auction) or `disconnected_at` tracking.
  - `auction_sessions`: Needs `timer_expires_at` populated for multiplayer too (currently `null` in multiplayer), plus server-driven spotlight/transition timestamps (e.g., `lot_resolved_at` / `spotlight_ends_at`) if lot advancement is server-authoritative rather than host-browser-triggered.
  - `auction_franchise_states`: Already enforces integer INR purse invariants (`remaining_purse_inr + spent_inr = initial_purse_inr`). Watch `participant_id` `ON DELETE CASCADE` if a participant ever leaves an active auction.

---

## C. Existing Migration History

All 12 migrations in `drizzle/meta/_journal.json` match `drizzle/0000`–`0011` and reconcile cleanly to `src/db/schema.ts`:

| idx | Tag | Summary |
|---|---|---|
| `0` | `0000_init_rooms_participants` | Creates `room_status` enum, `rooms`, and `participants` with constraints & unique indexes. |
| `1` | `0001_mean_la_nuit` | Creates `auction_player_status`, `auction_session_status`, `player_role`, `players`, `auction_sessions`, `auction_players`, `auction_franchise_states`. |
| `2` | `0002_lame_polaris` | Adds `'Spinner'` to `player_role`; creates `auction_bids` & `unsold_players_log`; updates `rooms.bid_increment` default to `'0.10'`; adds `players` catalog/set/avatar columns & `auction_sessions` live bid columns. |
| `3` | `0003_lovely_boomerang` | Adds `'set_completed'` to `auction_session_status`; creates `auction_set_orders`; adds `auction_sessions.current_set_code`. |
| `4` | `0004_organic_masque` | Widens `auction_bids.bid_amount_inr` to `bigint`; sets `rooms.virtual_purse` default to `100`; adds integer-INR columns (`*_inr`), `rules_version`, `rules_acknowledged*`, and INR check constraints; backfills `auction_franchise_states` INR columns. |
| `5` | `0005_nebulous_king_cobra` | Adds `auction_sessions.rules_version`. |
| `6` | `0006_mature_greymalkin` | Adds single-player & AI columns (`game_mode`, `ai_difficulty`, `ai_opponent_count`, `is_ai`, `ai_identifier`, `participant_status`, `human_participant_id`, `human_franchise_id`) + check constraints. |
| `7` | `0007_same_toad` | Creates `auction_activity_log`; adds `state_version`, `next_ai_action_at`, `ai_pending_franchise_id`, `timer_expires_at` to `auction_sessions`. |
| `8` | `0008_same_vindicator` | Adds `auction_activity_log.metadata` (`jsonb`). |
| `9` | `0009_fair_carmella_unuscione` | Creates `gameplay_events` and `user_feedback`. |
| `10` | `0010_giant_bloodscream` | Adds `auction_sessions.ai_strategy_state` and 11 player valuation/rating columns + `players_auction_tier_idx` to `players`. |
| `11` | `0011_brown_deathbird` | Adds `intro_phase`, `intro_pool_type`, `intro_pool_code`, `intro_countdown_ends_at` to `auction_sessions`. |

---

## D. Auction Engine Architecture

### 1. Bid Validation (`executeBidInTx` in `src/lib/services/auction-service.ts`)
1. **Pool Intro Guard:** Rejects if `session.introPhase !== 'none'` (`POOL_INTRO_ACTIVE`).
2. **Pass / Lead Guard:** Rejects if `franchiseState.franchiseId` is in `session.passedFranchiseIds` (`ALREADY_PASSED`) or equals `session.leadingFranchiseId` (`ALREADY_LEADING`).
3. **Lot Status Guard:** Rejects if `lotRow.auctionPlayer.status !== 'active'` (`LOT_NOT_ACTIVE`).
4. **Squad & Overseas Limits:** Rejects if `franchiseState.remainingSquadSlots <= 0` (`SQUAD_FULL`), or if `player.isOverseas` and count of `sold` overseas players for that franchise `>= MAX_OVERSEAS_PLAYERS` (`8`) (`OVERSEAS_LIMIT`).
5. **Increment & Stale Check:** Computes `requiredBid = calculateNextValidBid(currentBid, basePrice)` (`+0.10 Cr` below `₹1 Cr`, `+0.25 Cr` at/above `₹1 Cr` via integer Lakhs). If `expectedAmount` is provided and differs in Lakhs, rejects with `STALE_BID`.
6. **Purse Check:** Computes `availablePurseInr = Math.min(remainingPurseInr, croresToInr(Number(remainingPurse)))`; rejects if `< croresToInr(requiredBid)` (`INSUFFICIENT_PURSE`).

### 2. Purse Deduction & Marking Player Sold (`resolveCurrentLotInTx`)
- **No purse is deducted on a bid** — only `auction_bids` is inserted and `auction_sessions` (`currentBid`, `currentBidInr`, `previousBid`, `previousBidInr`, `leadingFranchiseId`, `leadingParticipantId`, `stateVersion`, `timerExpiresAt`) is updated.
- **On resolution (`resolveCurrentLotInTx`):**
  - If `leadingFranchiseId && currentBid !== null`:
    1. Atomically transitions `auction_players`: `UPDATE ... SET status = 'sold', final_selling_price, final_selling_price_inr, winning_franchise_id WHERE id = ... AND status = 'active'`. If 0 rows returned, exits idempotently (prevents double-deduction).
    2. Locks `auction_franchise_states` row (`FOR UPDATE`), verifies `remainingSquadSlots > 0` and `remainingPurseInr >= finalPriceInr`, deducts `finalPriceInr`, increments `spentInr` and `playersPurchased`, decrements `remainingSquadSlots`.
    3. Clears `timerExpiresAt`, `nextAiActionAt`, `aiPendingFranchiseId`, increments `stateVersion`, records `SOLD` activity.
  - Else (zero bids):
    1. Atomically transitions `auction_players` to `'unsold'` (`WHERE status = 'active'`).
    2. Inserts into `unsold_players_log` (Set O) **only if** `player.isCapped && player.cappedStatus === 'Capped' && player.setCode !== 'O'` (`onConflictDoNothing`).
    3. Clears timer & increments `stateVersion`, records `UNSOLD` activity.

### 3. Timers: Single-Player vs Multiplayer
- **Single-Player (DB-persisted deadline):** `timer_expires_at` is persisted in `auction_sessions` on lot open, bid, resume, and pool-intro completion. Client (`LiveAuctionControlRoom`) ticks every 250ms against `timerExpiresAt - (Date.now() + serverClockOffsetMsRef.current)` and calls `POST /api/single-player/[code]/resolve` when hitting 0 (also reconciled server-side on `GET` or `ai-tick`).
- **Multiplayer (Currently In-Memory Only!):** `auction-service.ts` leaves `timerExpiresAt = null` whenever `room.gameMode !== 'single_player'`. Instead, `AuctionEngineManager` (`src/lib/realtime/auction-engine.ts`) keeps `remainingSeconds` in an in-memory `Map` and runs a per-room `setInterval(..., 1000)` on the Socket.IO process, emitting `auction:timer` every second and calling `resolveCurrentLotInSession(roomId)` at 0.

### 4. Transactions & Row Locks
- All core mutations (`placeBidInSession`, `placeSinglePlayerBidByCode`, `passLotInSession`, `resolveCurrentLotInSession`, `advanceNextPlayerInSession`, `reauctionLotInSession`, `setPausedInSession`, `enterSetInSession`, `startPoolIntroCountdownInSession`, `completePoolIntroCountdownInSession`, `processPendingAiTurnInSession`) run inside `runDbOperation(db => db.transaction(...))` with `SELECT ... FOR UPDATE` on `auction_sessions`, `auction_players`, and `auction_franchise_states`.
- `placeSinglePlayerBidByCode` optimizes round-trips by locking `auction_sessions` + reading `participants` in parallel, then locking `auction_franchise_states` + `auction_players` in parallel, returning a `CompactBidDelta` (`compact: true`) so clients don't re-receive all 300 players per bid.

### 5. Reusable vs Separated Logic
- **Safely Reusable in `auction-service.ts`:** `initializeAuctionSessionInTx`, `executeBidInTx`, `executePassInTx`, `resolveCurrentLotInTx`, `advanceNextPlayerInSession`, `reauctionLotInSession`, `setPausedInSession`, `enterSetInSession`, `startPoolIntroCountdownInSession`, `completePoolIntroCountdownInSession`, `reconcilePoolIntroInTx`, `buildSessionSnapshot` (skipping `soloInsight` when `gameMode === 'multiplayer'`), `recordActivityInTx`, `getOverseasCountByFranchiseInTx`.
- **Single-Player-Specific (Keep Separated):** `syncSinglePlayerAiScheduleInTx`, `processPendingAiTurnInSession`, `soloInsight` generation, `placeSinglePlayerBidByCode` (or extract a shared `placeMultiplayerBidByCode` / `placeBidFastInTx` without copying business rules).
- **Needs Refactoring for Multiplayer:** `AuctionEngineManager` (`src/lib/realtime/auction-engine.ts`) duplicates validation, maintains an out-of-sync in-memory `activity` array, and keeps `remainingSeconds` out of Postgres.

---

## E. Reusable Components and Services

- **UI Components (`src/components/`):**
  - **Auction Arena (Reusable):** `LiveAuctionControlRoom`, `MobileAuctionArena`, `GameFranchiseBar`, `GamePlayerStage`, `GameBiddingPanel`, `GameActivitySidebar`, `GameBottomQueue`, `GameSoldOverlay`, `GameUnsoldOverlay`, `SetCompletionOverlay`, `PoolBriefingScreen`, `PreAuctionOnboardingScreen`, `AuctionCountdownOverlay`, `PlayerProfileModal`, `MyFranchiseDrawer`, `MyFranchisePanel`, `ParticipantsDrawer`, `FinalAuctionSummaryModal`, `AuctionHowToPlayModal`.
  - **Lobby (Multiplayer-ready):** `HostPreAuctionPanel`, `PreAuctionRulesScreen`, `RoomSettingsModal`.
  - **Sets / Shared:** `SetOverviewBrowser`, `SetOverviewCard`, `SetDetailPreview`, `SetOUnsoldSection`, `EnterSetConfirmModal`, `AudioControlPill`, `AudioSettingsModal`, `FeedbackModal`, `FranchiseBadge`, `CartoonPlayerArt`, `StadiumIllustration`.
- **Domain & Utility Modules (`src/lib/`):**
  - `src/lib/auction-rules.ts` (official increments, Lakh/Crore/INR math, set progression `A..P`, `MARQUEE_SET_CODE = 'MQ'`, sequential comparator, rules text & versioning)
  - `src/lib/auction-mappers.ts` (maps `PublicAuctionSessionSnapshot` -> `AuctionStateSnapshot` & `Player`)
  - `src/lib/franchises.ts` (10 canonical franchises + legacy alias normalization)
  - `src/lib/pool-briefing.ts`, `src/lib/pre-auction-onboarding.ts`, `src/lib/set-overview.ts`, `src/lib/avatar-system.ts`
  - `src/lib/services/room-service.ts`, `player-service.ts`, `set-service.ts`, `operations-service.ts`, `db-readiness.ts`
  - `src/lib/api/route-helpers.ts`, `rate-limit.ts`

---

## F. Missing Multiplayer Capabilities

1. **Production Socket.IO Deployment & Env Wiring:** `.env.local` and `.env.vercel.production` lack `NEXT_PUBLIC_SOCKET_URL`, `SOCKET_SERVER_INTERNAL_URL`, `SOCKET_PORT`, and `CORS_ORIGIN`. Without a deployed Socket.IO host (`server/index.ts`), `useRoomSocket` defaults to `http://localhost:4000`, making live multiplayer bidding unusable in production.
2. **REST Endpoints & Fallback for Live Auction Actions:** `/api/rooms/[code]/auction/` only has `GET`, `enter-set`, `pool-intro/start`, and `pool-intro/complete`. There are no REST APIs for multiplayer `bid`, `pass`, `next`, `pause`, `resume`, `reauction`, or `resolve` (nor polling fallback when WebSockets are blocked/disconnected).
3. **Server-Authoritative `timer_expires_at` for Multiplayer:** `auction-service.ts` only persists `timerExpiresAt` in `single_player` mode. Multiplayer timers live solely in `AuctionEngineManager` RAM.
4. **Server-Side Auto-Advance After SOLD / UNSOLD:** `GameSoldOverlay` (5s) and `GameUnsoldOverlay` (2.5s) currently rely on the **host's browser** (`canControlLot={isHost}`) to invoke `onNextPlayer()`. If the host disconnects or refreshes during the spotlight, the room hangs indefinitely.
5. **Host Disconnect Recovery / Auto-Transfer During Live Auction:** `leaveRoom` promotes a new host on explicit leave, but Socket.IO `disconnect` only flips `isOnline = false`. An offline host blocks `next_player`, `enter_set`, `reauction`, `pause`, and `pool-intro/start`.
6. **Bidding Fast-Path & `requestId` Idempotency in Multiplayer:** `socket.on('auction:place_bid')` calls `placeBidInSession` (not compact delta, no `requestId` from client, no `allFranchises` pre-pass). Also `executeBidInTx` only checks `haveAllEligibleRivalsPassed` (to instant-win) when `room.gameMode === 'single_player'`.
7. **Compact Broadcast Payloads:** Socket.IO emits full `auction:state` (containing all 300 serialized players!) on every bid, pass, join, and disconnect.
8. **Room Authorization on Read Endpoints:** `GET /api/rooms/[code]` and `GET /api/rooms/[code]/auction` allow unauthenticated reads for multiplayer rooms (only gated when `game_mode === 'single_player'`).

---

## G. Potential Technical Risks

1. **CRITICAL — `leaveRoom` Cascade Data Loss Mid-Auction:** `leaveRoom()` (`src/lib/services/room-service.ts:1045`) deletes the `participants` row without checking `room.status === 'waiting'`. Because `auction_franchise_states.participant_id` and `auction_bids.participant_id` both use `ON DELETE CASCADE`, calling `POST /api/rooms/[code]/leave` during an active or completed auction deletes the franchise's state and bid history while leaving `auction_players.winning_franchise_id` orphaned.
2. **CRITICAL — `AuctionEngineManager` In-Memory State Drift & Race Conditions:**
   - `/internal/emit` (`server/create-socket-server.ts:223-256`) forwards `auction:state` to clients when REST routes (`enter-set`, `pool-intro/start`, `pool-intro/complete`) mutate DB, **but never updates `auctionEngine.rooms`**. The Socket.IO timer loop continues ticking stale in-memory state and can call `resolveCurrentLotInSession` prematurely or overwrite state.
   - `AuctionEngineManager.tickRoom` decrements `entry.state.remainingSeconds` **outside** `withRoomLock`, racing with `placeBid` resetting `remainingSeconds`.
   - `AuctionEngineManager` calls `mergeDbSnapshot(..., { preserveActivity: true })` and pushes synthetic `evt-*` activity items into memory, diverging from `auction_activity_log` in PostgreSQL.
3. **HIGH — In-Memory Singletons Across Serverless / Multi-Instance Deployments:**
   - `recentBidIdempotencyCache` (`src/lib/services/auction-service.ts`) and `buckets` (`src/lib/api/rate-limit.ts`) are process-local `Map`s (ineffective across multiple Vercel serverless lambdas).
   - `AuctionEngineManager` and `activeSockets` (`server/create-socket-server.ts`) are single-process in-memory maps (require a single Socket.IO instance or Redis/Postgres adapter if horizontally scaled).
4. **HIGH — Payload Size & DB Query Volume on Multiplayer Bids:** Every `auction:state` broadcast serializes all 300 players + 60 activities + 40 bids (`buildSessionSnapshot` runs 6 queries per mutation). With 10 concurrent players bidding rapidly, sending full snapshots over Socket.IO on every bid risks latency spikes and redundant Neon DB load.
5. **MEDIUM — `bid_increment` Room Setting vs Hardcoded Two-Tier Rule:** `rooms.bid_increment` and `auction_sessions.bid_increment` exist in schema and create/settings APIs, yet `calculateNextValidBid()` hardcodes `+0.10 Cr / +0.25 Cr` (the UI displays both in different places).
6. **MEDIUM — `passLotInSession` Does Not Verify `participant.isOnline`:** Unlike `placeBidInSession`, `passLotInSession` allows offline/disconnected DB state to pass, though socket handlers check membership.

---

## H. Recommended Architecture

Use a **Hybrid Authoritative PostgreSQL + Persistent Socket.IO + REST Fallback** architecture:

1. **PostgreSQL as Single Source of Truth (Including Timers & Transitions):**
   - Persist `timer_expires_at` in `auction_sessions` for **multiplayer** identically to single-player on lot open, bid, resume, and pool-intro completion.
   - Add server-side `spotlight_ends_at` (or resolve-to-next-lot deadline) so SOLD/UNSOLD transitions do not depend on the host's browser tab remaining open.
2. **Thin, Stateless Socket.IO Relay (`server/create-socket-server.ts`):**
   - Eliminate duplicate validation and synthetic activity generation in `AuctionEngineManager`.
   - Keep only lightweight per-room timer scheduling (`timerExpiresAt` / `spotlightEndsAt`) + room presence tracking in the Socket.IO server, delegating all state transitions to `auction-service.ts`.
   - Broadcast **compact bid/pass/timer deltas** (`CompactBidDelta` + `serverNow`) over Socket.IO for bids/passes, and reserve full `auction:state` snapshots for lot open, resolution, set completion, and `auction:sync` reconnects.
3. **REST Parity for Multiplayer Auction Actions:**
   - Expose `POST /api/rooms/[code]/auction/{bid,pass,next,pause,reauction,resolve}` calling the same `auction-service.ts` transactional functions + `emitInternalRoomEvent`, so multiplayer works seamlessly even behind restrictive corporate WebSocket proxies or brief socket drops.
4. **Shared Bid Fast-Path & Idempotency:**
   - Generalize `placeSinglePlayerBidByCode` into a shared `placeBidByCode` (or `placeBidInSession` with `allFranchises` + DB/in-tx idempotency) supporting both `single_player` and `multiplayer`, and enable `haveAllEligibleRivalsPassed` auto-resolution on bids in multiplayer too.
5. **Independent Socket.IO Service Hosting:**
   - Host `server/index.ts` on a persistent Node.js host (Railway / Render / Fly.io) with `DATABASE_URL`, `SESSION_SECRET`, `INTERNAL_API_SECRET`, `CORS_ORIGIN`, `SOCKET_PORT`, and wire `NEXT_PUBLIC_SOCKET_URL` + `SOCKET_SERVER_INTERNAL_URL` in Vercel.

---

## I. Existing Code That Must Remain Untouched

To guarantee zero regression to the working Single-Player and Demo experiences:
- `src/lib/ai/*` (all 19 AI valuation, personality, scarcity, budget, and decision modules)
- `src/lib/services/single-player-service.ts` and `src/lib/services/ai-auction-service.ts`
- `src/app/single-player/**`, `src/app/api/single-player/**`, `src/lib/api/single-player-client.ts`, `src/lib/validation/single-player.ts`
- `src/components/auction/SoloAiInsightPanel.tsx` and `src/app/auction/demo/page.tsx` + `src/lib/demo-auction.ts`
- Single-player branches inside `src/lib/services/auction-service.ts` (`syncSinglePlayerAiScheduleInTx`, `soloInsight` in `buildSessionSnapshot`, `placeSinglePlayerBidByCode`) — keep their behavior and response shapes identical.
- Existing `players` catalog data, `src/db/seed-players.ts`, `src/db/verify-migration-sync.ts`, and `src/lib/auction-rules.ts` core pricing/increment/set-order rules.

---

## J. Recommended Database Changes

All changes must be **additive forward-only Drizzle migrations** (`0012+`), preserving existing columns and constraints:
1. **`auction_sessions`:**
   - Add `spotlight_ends_at` (`timestamptz`, nullable) — server-authoritative deadline for SOLD (5s) / UNSOLD (2.5s) spotlight auto-advance when host disconnects or multiple clients observe expiry.
   - Optional: add `last_bid_request_id` (`varchar(64)`, nullable) or a lightweight `auction_bid_idempotency` / `request_id` column on `auction_bids` (`uniqueIndex` on `(auction_session_id, participant_id, request_id)`) so serverless multi-instance retries are DB-idempotent.
2. **`participants`:**
   - Add `disconnected_at` (`timestamptz`, nullable) to support host-grace-period timeout before host auto-transfer during live auctions.
3. **`rooms`:**
   - Optional for private room enhancements: `is_private` (`boolean`, default `true`), `allow_spectators` (`boolean`, default `false`) if spectator or public-room discovery is desired later.
   - Keep `auction_franchise_states.participant_id` / `auction_bids.participant_id` safe by blocking `leaveRoom` row deletion once `room.status !== 'waiting'` (mark `participant_status = 'left'` / `is_online = false` instead of `DELETE`).

---

## K. Recommended Implementation Sequence

1. **Phase 1 — Hardening & Auth/Room Safety (No UI changes yet):**
   - Fix `leaveRoom()` to disallow `DELETE` on `participants` once `room.status !== 'waiting'` (preserve `auction_franchise_states` and `auction_bids`).
   - Add DB migration (`0012`): `spotlight_ends_at` on `auction_sessions`, `disconnected_at` on `participants`, optional `request_id` idempotency on `auction_bids`.
   - Enforce participant/session auth on `GET /api/rooms/[code]/auction` for private rooms (or explicitly scope public preview fields).
2. **Phase 2 — Server-Authoritative Multiplayer Engine Unification:**
   - Update `auction-service.ts` to persist `timerExpiresAt` for `multiplayer` identically to `single_player`, and enable `haveAllEligibleRivalsPassed` auto-resolution on multiplayer bids.
   - Refactor `AuctionEngineManager` (`src/lib/realtime/auction-engine.ts`) to remove duplicated in-memory validation/synthetic activity, fix `tickRoom` lock race, reconcile `timerExpiresAt` & `spotlightEndsAt` against DB, and handle `/internal/emit` `auction:state` cache sync in `server/create-socket-server.ts`.
3. **Phase 3 — REST Parity & Compact Delta Broadcasts:**
   - Add `POST /api/rooms/[code]/auction/{bid,pass,next,pause,reauction,resolve}` routes calling `auction-service.ts` + `emitInternalRoomEvent`.
   - Broadcast `CompactBidDelta` (`auction:bid_delta`) on Socket.IO bids to eliminate 300-player payload broadcasts per bid.
   - Add server-side host disconnect grace timeout + auto-advance / host-transfer so rooms never deadlock.
4. **Phase 4 — Frontend Multiplayer Resilience (`LiveAuctionControlRoom` & `useRoomSocket`):**
   - Wire `LiveAuctionControlRoom` multiplayer mode to use `timerExpiresAt` + `serverClockOffsetMsRef` (matching single-player smooth 250ms clock) instead of waiting only on 1s socket ticks.
   - Add `requestId` optimistic bid + REST fallback when `connectionStatus !== 'connected'`.
   - Surface disconnect/reconnecting banners, host-transfer notices, and remove mock-data links (`/dashboard`, `/results`, `/squad`) or wire them to real session queries if exposed.
5. **Phase 5 — Infrastructure, Integration Tests & Production Verification:**
   - Provision persistent Socket.IO Node.js service (`npm run socket:start`), configure `NEXT_PUBLIC_SOCKET_URL`, `SOCKET_SERVER_INTERNAL_URL`, `INTERNAL_API_SECRET`, `CORS_ORIGIN`.
   - Expand `tests/realtime.integration.test.ts` to cover live multi-client bidding, concurrent bid conflict (`STALE_BID`), pass-to-resolve, timer expiry resolution, host disconnect recovery, and REST+Socket hybrid sync, while running full single-player regression suite (`npm test`).
