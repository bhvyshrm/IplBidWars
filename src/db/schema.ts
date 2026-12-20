import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  integer,
  bigint,
  boolean,
  numeric,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import type { CartoonAvatarConfig } from '@/lib/avatar-system';

export interface VerifiedPlayerStats {
  matches?: number;
  innings?: number;
  runs?: number;
  strikeRate?: number;
  average?: number;
  hundreds?: number;
  fifties?: number;
  wickets?: number;
  economy?: number;
  bowlingAverage?: number;
  bowlingStrikeRate?: number;
  bestFigures?: string;
  catches?: number;
  stumpings?: number;
  recentFormScore?: number;
  format?: string;
  seasonRange?: string;
  source?: string;
  verifiedAt?: string;
}

export type PlayerAuctionTier = 'MARQUEE' | 'PREMIUM' | 'REGULAR' | 'EMERGING';

export interface FranchiseSessionStrategy {
  franchiseId: string;
  /** 1-2 pre-auction priority marquee player IDs dynamically selected for this session. */
  signatureTargetIds: string[];
  /** Secondary high-value watchlist player IDs that this team may target competitively. */
  secondaryTargetIds: string[];
  /** Bounded session variation around aggression (-0.12 to +0.12). */
  aggressionDelta: number;
  /** Probability/tendency to delay entering early marquee bidding wars (0 to 1). */
  patienceBias: number;
  /** Willingness multiplier perturbation (e.g. 0.92 to 1.10) to avoid identical sessions. */
  valuationVariance: number;
  /** Rivalry franchise IDs most likely to trigger stubborn bidding battles in this session. */
  rivalFranchiseIds: string[];
}

export interface SessionAiStrategyState {
  version: number;
  seed: number;
  franchises: Record<string, FranchiseSessionStrategy>;
}

export interface AuctionActivityMetadata {
  headline?: string;
  reasons?: string[];
  evaluationVersion?: string;
  personalityId?: string;
  personalityName?: string;
  personalityVersion?: string;
  difficulty?: AiDifficulty;
  squadMissingRoles?: string[];
  currentBidCrores?: number | null;
  qualityScore?: number;
  franchiseValueScore?: number;
  budgetReserveCrores?: number;
  confidenceLevel?: 'low' | 'medium' | 'high';
  dataCompleteness?: number;
  maxWillingnessCrores?: number;
  priorityTier?: string;
  roleNeedScore?: number;
  scarcityScore?: number;
  reasonCode?: string;
  decisionTimestamp?: string;
  isBiddingWar?: boolean;
  activeCompetitorCount?: number;
  milestoneCrores?: number | null;
  commentaryTag?: string;
}

export const roomStatusEnum = pgEnum('room_status', [
  'waiting',
  'starting',
  'completed',
]);

export const playerRoleEnum = pgEnum('player_role', [
  'Batter',
  'Bowler',
  'All-rounder',
  'Wicketkeeper',
  'Spinner',
]);

export const auctionSessionStatusEnum = pgEnum('auction_session_status', [
  'initializing',
  'active',
  'paused',
  'set_completed',
  'completed',
]);

export const auctionPlayerStatusEnum = pgEnum('auction_player_status', [
  'upcoming',
  'active',
  'sold',
  'unsold',
]);

export const rooms = pgTable(
  'rooms',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 12 }).notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    hostParticipantId: uuid('host_participant_id'),
    status: roomStatusEnum('status').default('waiting').notNull(),
    maxParticipants: integer('max_participants').default(10).notNull(),
    virtualPurse: integer('virtual_purse').default(100).notNull(),
    virtualPurseInr: bigint('virtual_purse_inr', { mode: 'number' })
      .default(1000000000)
      .notNull(),
    rulesVersion: varchar('rules_version', { length: 64 })
      .default('ipl-rules-v1')
      .notNull(),
    minSquadSize: integer('min_squad_size').default(15).notNull(),
    maxSquadSize: integer('max_squad_size').default(25).notNull(),
    auctionTimerDuration: integer('auction_timer_duration').default(15).notNull(),
    bidIncrement: numeric('bid_increment', { precision: 6, scale: 2 })
      .default('0.10')
      .notNull(),
    gameMode: varchar('game_mode', { length: 24 })
      .default('multiplayer')
      .notNull(),
    aiDifficulty: varchar('ai_difficulty', { length: 24 }),
    aiOpponentCount: integer('ai_opponent_count').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('rooms_code_unique_idx').on(table.code),
    index('rooms_status_idx').on(table.status),
    check(
      'rooms_max_participants_check',
      sql`${table.maxParticipants} >= 2 AND ${table.maxParticipants} <= 10`
    ),
    check(
      'rooms_virtual_purse_check',
      sql`${table.virtualPurse} >= 50 AND ${table.virtualPurse} <= 300`
    ),
    check(
      'rooms_virtual_purse_inr_check',
      sql`${table.virtualPurseInr} > 0`
    ),
    check(
      'rooms_squad_bounds_check',
      sql`${table.minSquadSize} >= 11 AND ${table.maxSquadSize} <= 30 AND ${table.minSquadSize} < ${table.maxSquadSize}`
    ),
    check(
      'rooms_timer_check',
      sql`${table.auctionTimerDuration} >= 5 AND ${table.auctionTimerDuration} <= 120`
    ),
    check(
      'rooms_game_mode_check',
      sql`${table.gameMode} IN ('multiplayer', 'single_player')`
    ),
    check(
      'rooms_ai_difficulty_check',
      sql`${table.aiDifficulty} IS NULL OR ${table.aiDifficulty} IN ('easy', 'medium', 'hard')`
    ),
    check(
      'rooms_ai_opponent_count_check',
      sql`${table.aiOpponentCount} >= 0 AND ${table.aiOpponentCount} <= 9`
    ),
  ]
);

export const participants = pgTable(
  'participants',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    displayName: varchar('display_name', { length: 40 }).notNull(),
    normalizedDisplayName: varchar('normalized_display_name', {
      length: 40,
    }).notNull(),
    selectedFranchise: varchar('selected_franchise', { length: 32 }),
    isReady: boolean('is_ready').default(false).notNull(),
    rulesAcknowledged: boolean('rules_acknowledged').default(false).notNull(),
    rulesAcknowledgedAt: timestamp('rules_acknowledged_at', { withTimezone: true }),
    acknowledgedRulesVersion: varchar('acknowledged_rules_version', { length: 64 }),
    isHost: boolean('is_host').default(false).notNull(),
    isOnline: boolean('is_online').default(true).notNull(),
    isAi: boolean('is_ai').default(false).notNull(),
    aiIdentifier: varchar('ai_identifier', { length: 64 }),
    aiDifficulty: varchar('ai_difficulty', { length: 24 }),
    participantStatus: varchar('participant_status', { length: 24 })
      .default('active')
      .notNull(),
    sessionTokenHash: varchar('session_token_hash', { length: 128 }).notNull(),
    joinedAt: timestamp('joined_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('participants_room_id_idx').on(table.roomId),
    uniqueIndex('participants_room_franchise_unique_idx').on(
      table.roomId,
      table.selectedFranchise
    ),
    uniqueIndex('participants_room_name_unique_idx').on(
      table.roomId,
      table.normalizedDisplayName
    ),
  ]
);

export const players = pgTable(
  'players',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    playerCode: varchar('player_code', { length: 24 }),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    normalizedName: varchar('normalized_name', { length: 120 }).notNull(),
    setCode: varchar('set_code', { length: 4 }).default('A').notNull(),
    setCategory: varchar('set_category', { length: 80 })
      .default('Indian Batters')
      .notNull(),
    playerTier: varchar('player_tier', { length: 24 })
      .default('Indian')
      .notNull(),
    nationality: varchar('nationality', { length: 80 }).notNull(),
    isOverseas: boolean('is_overseas').default(false).notNull(),
    age: integer('age'),
    primaryRole: playerRoleEnum('primary_role').notNull(),
    battingStyle: varchar('batting_style', { length: 80 }).notNull(),
    bowlingStyle: varchar('bowling_style', { length: 80 }),
    cappedStatus: varchar('capped_status', { length: 20 })
      .default('Capped')
      .notNull(),
    isCapped: boolean('is_capped').default(true).notNull(),
    basePrice: numeric('base_price', { precision: 6, scale: 2 }).notNull(),
    basePriceInr: integer('base_price_inr').default(10000000).notNull(),
    priceTier: varchar('price_tier', { length: 40 })
      .default('Established')
      .notNull(),
    pricingReason: varchar('pricing_reason', { length: 400 })
      .default('')
      .notNull(),
    auctionStatus: auctionPlayerStatusEnum('auction_status')
      .default('upcoming')
      .notNull(),
    avatarId: varchar('avatar_id', { length: 64 }).default('').notNull(),
    avatarConfig: jsonb('avatar_config').$type<CartoonAvatarConfig | null>(),
    previousFranchise: varchar('previous_franchise', { length: 80 }),
    profileImageUrl: varchar('profile_image_url', { length: 500 }),
    stats: jsonb('stats').$type<VerifiedPlayerStats | null>(),
    auctionTier: varchar('auction_tier', { length: 24 })
      .$type<PlayerAuctionTier>()
      .default('REGULAR')
      .notNull(),
    playerRating: integer('player_rating').default(70).notNull(),
    reputationScore: integer('reputation_score').default(65).notNull(),
    battingImpact: integer('batting_impact').default(65).notNull(),
    bowlingImpact: integer('bowling_impact').default(65).notNull(),
    allRoundValue: integer('all_round_value').default(55).notNull(),
    consistencyScore: integer('consistency_score').default(68).notNull(),
    roleScarcity: integer('role_scarcity').default(60).notNull(),
    expectedAuctionValue: numeric('expected_auction_value', {
      precision: 6,
      scale: 2,
    })
      .default('1.00')
      .notNull(),
    minimumCompetitiveValue: numeric('minimum_competitive_value', {
      precision: 6,
      scale: 2,
    })
      .default('0.50')
      .notNull(),
    maximumCompetitiveValue: numeric('maximum_competitive_value', {
      precision: 6,
      scale: 2,
    })
      .default('3.00')
      .notNull(),
    isAvailable: boolean('is_available').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('players_normalized_name_unique_idx').on(table.normalizedName),
    uniqueIndex('players_player_code_unique_idx').on(table.playerCode),
    index('players_set_code_idx').on(table.setCode),
    index('players_player_tier_idx').on(table.playerTier),
    index('players_capped_status_idx').on(table.cappedStatus),
    index('players_primary_role_idx').on(table.primaryRole),
    index('players_nationality_idx').on(table.nationality),
    index('players_is_available_idx').on(table.isAvailable),
    index('players_base_price_idx').on(table.basePrice),
    index('players_auction_tier_idx').on(table.auctionTier),
    check('players_base_price_positive_check', sql`${table.basePrice} > 0`),
    check('players_base_price_inr_positive_check', sql`${table.basePriceInr} > 0`),
    check(
      'players_age_range_check',
      sql`${table.age} IS NULL OR (${table.age} >= 14 AND ${table.age} <= 55)`
    ),
  ]
);

export const auctionSessions = pgTable(
  'auction_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id')
      .notNull()
      .references(() => rooms.id, { onDelete: 'cascade' }),
    status: auctionSessionStatusEnum('status')
      .default('initializing')
      .notNull(),
    currentSetCode: varchar('current_set_code', { length: 4 }),
    currentLotSequence: integer('current_lot_sequence').default(1).notNull(),
    totalPlayers: integer('total_players').notNull(),
    initialPurse: integer('initial_purse').notNull(),
    initialPurseInr: bigint('initial_purse_inr', { mode: 'number' })
      .default(1000000000)
      .notNull(),
    rulesVersion: varchar('rules_version', { length: 64 })
      .default('ipl-rules-v1')
      .notNull(),
    minSquadSize: integer('min_squad_size').notNull(),
    maxSquadSize: integer('max_squad_size').notNull(),
    auctionTimerDuration: integer('auction_timer_duration').notNull(),
    bidIncrement: numeric('bid_increment', { precision: 6, scale: 2 }).notNull(),
    currentBid: numeric('current_bid', { precision: 6, scale: 2 }),
    currentBidInr: bigint('current_bid_inr', { mode: 'number' }),
    previousBid: numeric('previous_bid', { precision: 6, scale: 2 }),
    previousBidInr: bigint('previous_bid_inr', { mode: 'number' }),
    leadingFranchiseId: varchar('leading_franchise_id', { length: 32 }),
    leadingParticipantId: uuid('leading_participant_id'),
    passedFranchiseIds: jsonb('passed_franchise_ids')
      .$type<string[]>()
      .default([])
      .notNull(),
    startedByParticipantId: uuid('started_by_participant_id').references(
      () => participants.id,
      { onDelete: 'set null' }
    ),
    gameMode: varchar('game_mode', { length: 24 })
      .default('multiplayer')
      .notNull(),
    aiDifficulty: varchar('ai_difficulty', { length: 24 }),
    humanParticipantId: uuid('human_participant_id').references(
      () => participants.id,
      { onDelete: 'set null' }
    ),
    humanFranchiseId: varchar('human_franchise_id', { length: 32 }),
    stateVersion: integer('state_version').default(1).notNull(),
    nextEventSequence: integer('next_event_sequence').default(1).notNull(),
    nextAiActionAt: timestamp('next_ai_action_at', { withTimezone: true }),
    aiPendingFranchiseId: varchar('ai_pending_franchise_id', { length: 32 }),
    timerExpiresAt: timestamp('timer_expires_at', { withTimezone: true }),
    introPhase: varchar('intro_phase', { length: 24 })
      .$type<PoolIntroPhase>()
      .default('none')
      .notNull(),
    introPoolType: varchar('intro_pool_type', { length: 24 }).$type<PoolIntroType | null>(),
    introPoolCode: varchar('intro_pool_code', { length: 16 }),
    introCountdownEndsAt: timestamp('intro_countdown_ends_at', { withTimezone: true }),
    aiStrategyState: jsonb('ai_strategy_state').$type<SessionAiStrategyState | null>(),
    startedAt: timestamp('started_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('auction_sessions_room_id_unique_idx').on(table.roomId),
    index('auction_sessions_status_idx').on(table.status),
    check(
      'auction_sessions_total_players_check',
      sql`${table.totalPlayers} > 0`
    ),
    check(
      'auction_sessions_lot_seq_check',
      sql`${table.currentLotSequence} >= 1`
    ),
  ]
);

export const auctionPlayers = pgTable(
  'auction_players',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionSessionId: uuid('auction_session_id')
      .notNull()
      .references(() => auctionSessions.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'restrict' }),
    sequenceNumber: integer('sequence_number').notNull(),
    basePrice: numeric('base_price', { precision: 6, scale: 2 }).notNull(),
    basePriceInr: bigint('base_price_inr', { mode: 'number' })
      .default(10000000)
      .notNull(),
    status: auctionPlayerStatusEnum('status').default('upcoming').notNull(),
    finalSellingPrice: numeric('final_selling_price', {
      precision: 6,
      scale: 2,
    }),
    finalSellingPriceInr: bigint('final_selling_price_inr', { mode: 'number' }),
    winningFranchiseId: varchar('winning_franchise_id', { length: 32 }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('auction_players_session_player_unique_idx').on(
      table.auctionSessionId,
      table.playerId
    ),
    uniqueIndex('auction_players_session_seq_unique_idx').on(
      table.auctionSessionId,
      table.sequenceNumber
    ),
    index('auction_players_session_status_idx').on(
      table.auctionSessionId,
      table.status
    ),
    check(
      'auction_players_seq_positive_check',
      sql`${table.sequenceNumber} >= 1`
    ),
    check(
      'auction_players_base_price_positive_check',
      sql`${table.basePrice} > 0`
    ),
    check(
      'auction_players_selling_price_check',
      sql`${table.finalSellingPrice} IS NULL OR ${table.finalSellingPrice} >= ${table.basePrice}`
    ),
  ]
);

export const auctionFranchiseStates = pgTable(
  'auction_franchise_states',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionSessionId: uuid('auction_session_id')
      .notNull()
      .references(() => auctionSessions.id, { onDelete: 'cascade' }),
    franchiseId: varchar('franchise_id', { length: 32 }).notNull(),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => participants.id, { onDelete: 'cascade' }),
    initialPurse: numeric('initial_purse', { precision: 8, scale: 2 }).notNull(),
    initialPurseInr: bigint('initial_purse_inr', { mode: 'number' })
      .default(1000000000)
      .notNull(),
    remainingPurse: numeric('remaining_purse', {
      precision: 8,
      scale: 2,
    }).notNull(),
    remainingPurseInr: bigint('remaining_purse_inr', { mode: 'number' })
      .default(1000000000)
      .notNull(),
    spentInr: bigint('spent_inr', { mode: 'number' }).default(0).notNull(),
    playersPurchased: integer('players_purchased').default(0).notNull(),
    remainingSquadSlots: integer('remaining_squad_slots').notNull(),
    isAi: boolean('is_ai').default(false).notNull(),
    aiIdentifier: varchar('ai_identifier', { length: 64 }),
    aiDifficulty: varchar('ai_difficulty', { length: 24 }),
    participantStatus: varchar('participant_status', { length: 24 })
      .default('active')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('auction_franchise_states_session_franchise_unique_idx').on(
      table.auctionSessionId,
      table.franchiseId
    ),
    uniqueIndex('auction_franchise_states_session_participant_unique_idx').on(
      table.auctionSessionId,
      table.participantId
    ),
    index('auction_franchise_states_session_idx').on(table.auctionSessionId),
    check(
      'auction_franchise_purse_check',
      sql`${table.initialPurse} > 0 AND ${table.remainingPurse} >= 0 AND ${table.remainingPurse} <= ${table.initialPurse}`
    ),
    check(
      'auction_franchise_purse_inr_check',
      sql`${table.initialPurseInr} > 0 AND ${table.remainingPurseInr} >= 0 AND ${table.remainingPurseInr} <= ${table.initialPurseInr} AND ${table.spentInr} >= 0 AND ${table.remainingPurseInr} + ${table.spentInr} = ${table.initialPurseInr}`
    ),
    check(
      'auction_franchise_slots_check',
      sql`${table.playersPurchased} >= 0 AND ${table.remainingSquadSlots} >= 0`
    ),
  ]
);

export const auctionBids = pgTable(
  'auction_bids',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionSessionId: uuid('auction_session_id')
      .notNull()
      .references(() => auctionSessions.id, { onDelete: 'cascade' }),
    auctionPlayerId: uuid('auction_player_id')
      .notNull()
      .references(() => auctionPlayers.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'restrict' }),
    franchiseId: varchar('franchise_id', { length: 32 }).notNull(),
    participantId: uuid('participant_id')
      .notNull()
      .references(() => participants.id, { onDelete: 'cascade' }),
    bidAmount: numeric('bid_amount', { precision: 6, scale: 2 }).notNull(),
    bidAmountInr: bigint('bid_amount_inr', { mode: 'number' }).notNull(),
    previousBidAmount: numeric('previous_bid_amount', { precision: 6, scale: 2 }),
    sequenceInLot: integer('sequence_in_lot').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('auction_bids_lot_seq_unique_idx').on(
      table.auctionPlayerId,
      table.sequenceInLot
    ),
    index('auction_bids_session_idx').on(table.auctionSessionId),
  ]
);

export const unsoldPlayersLog = pgTable(
  'unsold_players_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionSessionId: uuid('auction_session_id')
      .notNull()
      .references(() => auctionSessions.id, { onDelete: 'cascade' }),
    playerId: uuid('player_id')
      .notNull()
      .references(() => players.id, { onDelete: 'restrict' }),
    playerCode: varchar('player_code', { length: 24 }).notNull(),
    playerName: varchar('player_name', { length: 120 }).notNull(),
    originalSet: varchar('original_set', { length: 4 }).notNull(),
    nationality: varchar('nationality', { length: 80 }).notNull(),
    primaryRole: playerRoleEnum('primary_role').notNull(),
    playerStatus: varchar('player_status', { length: 20 }).notNull(),
    basePrice: numeric('base_price', { precision: 6, scale: 2 }).notNull(),
    basePriceInr: integer('base_price_inr').notNull(),
    auctionRemarks: varchar('auction_remarks', { length: 300 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex('unsold_players_log_session_player_unique_idx').on(
      table.auctionSessionId,
      table.playerId
    ),
    index('unsold_players_log_session_idx').on(table.auctionSessionId),
  ]
);

export const auctionSetOrders = pgTable(
  'auction_set_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionSessionId: uuid('auction_session_id')
      .notNull()
      .references(() => auctionSessions.id, { onDelete: 'cascade' }),
    setCode: varchar('set_code', { length: 4 }).notNull(),
    randomizedPlayerIds: jsonb('randomized_player_ids')
      .$type<string[]>()
      .notNull(),
    currentPosition: integer('current_position').default(0).notNull(),
    status: varchar('status', { length: 20 }).default('active').notNull(),
    initializedAt: timestamp('initialized_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('auction_set_orders_session_set_unique_idx').on(
      table.auctionSessionId,
      table.setCode
    ),
    index('auction_set_orders_session_idx').on(table.auctionSessionId),
    check(
      'auction_set_orders_pos_check',
      sql`${table.currentPosition} >= 0`
    ),
  ]
);

export const auctionActivityLog = pgTable(
  'auction_activity_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionSessionId: uuid('auction_session_id')
      .notNull()
      .references(() => auctionSessions.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 32 }).notNull(),
    playerId: uuid('player_id').references(() => players.id, {
      onDelete: 'set null',
    }),
    playerName: varchar('player_name', { length: 120 }),
    franchiseId: varchar('franchise_id', { length: 32 }),
    participantId: uuid('participant_id').references(() => participants.id, {
      onDelete: 'set null',
    }),
    actorName: varchar('actor_name', { length: 80 }),
    isAi: boolean('is_ai').default(false).notNull(),
    previousAmount: numeric('previous_amount', { precision: 6, scale: 2 }),
    amount: numeric('amount', { precision: 6, scale: 2 }),
    sequenceInLot: integer('sequence_in_lot'),
    message: varchar('message', { length: 400 }).notNull(),
    metadata: jsonb('metadata').$type<AuctionActivityMetadata | null>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('auction_activity_log_session_idx').on(
      table.auctionSessionId,
      table.createdAt
    ),
  ]
);

export const auctionEvents = pgTable(
  'auction_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    auctionSessionId: uuid('auction_session_id')
      .notNull()
      .references(() => auctionSessions.id, { onDelete: 'cascade' }),
    eventType: varchar('event_type', { length: 32 }).notNull(),
    sequenceNumber: integer('sequence_number').notNull(),
    playerId: uuid('player_id').references(() => players.id, {
      onDelete: 'set null',
    }),
    playerName: varchar('player_name', { length: 120 }),
    franchiseId: varchar('franchise_id', { length: 32 }),
    participantId: uuid('participant_id').references(() => participants.id, {
      onDelete: 'set null',
    }),
    actorName: varchar('actor_name', { length: 80 }),
    isAi: boolean('is_ai').default(false).notNull(),
    previousAmount: numeric('previous_amount', { precision: 6, scale: 2 }),
    amount: numeric('amount', { precision: 6, scale: 2 }),
    sequenceInLot: integer('sequence_in_lot'),
    message: varchar('message', { length: 400 }).notNull(),
    metadata: jsonb('metadata').$type<AuctionActivityMetadata | null>(),
    isDelivered: boolean('is_delivered').default(false).notNull(),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('auction_events_session_seq_idx').on(
      table.auctionSessionId,
      table.sequenceNumber
    ),
    index('auction_events_delivered_idx').on(table.isDelivered),
    index('auction_events_created_idx').on(table.createdAt),
    uniqueIndex('auction_events_session_seq_unique_idx').on(
      table.auctionSessionId,
      table.sequenceNumber
    ),
  ]
);

export const roomsRelations = relations(rooms, ({ many, one }) => ({
  participants: many(participants),
  auctionSession: one(auctionSessions, {
    fields: [rooms.id],
    references: [auctionSessions.roomId],
  }),
}));

export const participantsRelations = relations(participants, ({ one }) => ({
  room: one(rooms, {
    fields: [participants.roomId],
    references: [rooms.id],
  }),
}));

export const playersRelations = relations(players, ({ many }) => ({
  auctionEntries: many(auctionPlayers),
  unsoldLogEntries: many(unsoldPlayersLog),
}));

export const auctionSessionsRelations = relations(
  auctionSessions,
  ({ one, many }) => ({
    room: one(rooms, {
      fields: [auctionSessions.roomId],
      references: [rooms.id],
    }),
    startedByParticipant: one(participants, {
      fields: [auctionSessions.startedByParticipantId],
      references: [participants.id],
    }),
    auctionPlayers: many(auctionPlayers),
    setOrders: many(auctionSetOrders),
    franchiseStates: many(auctionFranchiseStates),
    bids: many(auctionBids),
    unsoldLog: many(unsoldPlayersLog),
    activityLog: many(auctionActivityLog),
  })
);

export const auctionActivityLogRelations = relations(
  auctionActivityLog,
  ({ one }) => ({
    auctionSession: one(auctionSessions, {
      fields: [auctionActivityLog.auctionSessionId],
      references: [auctionSessions.id],
    }),
  })
);

export const auctionEventsRelations = relations(
  auctionEvents,
  ({ one }) => ({
    auctionSession: one(auctionSessions, {
      fields: [auctionEvents.auctionSessionId],
      references: [auctionSessions.id],
    }),
    player: one(players, {
      fields: [auctionEvents.playerId],
      references: [players.id],
    }),
    participant: one(participants, {
      fields: [auctionEvents.participantId],
      references: [participants.id],
    }),
  })
);

export type AuctionEventRow = typeof auctionEvents.$inferSelect;
export type NewAuctionEventRow = typeof auctionEvents.$inferInsert;
export type AuctionEventType =
  | 'AUCTION_STARTED'
  | 'PLAYER_PRESENTED'
  | 'BID_PLACED'
  | 'PARTICIPANT_PASSED'
  | 'TIMER_UPDATED'
  | 'PLAYER_SOLD'
  | 'PLAYER_UNSOLD'
  | 'AUCTION_PAUSED'
  | 'AUCTION_RESUMED'
  | 'NEXT_PLAYER'
  | 'SET_COMPLETED'
  | 'AUCTION_COMPLETED'
  | 'HOST_TRANSFERRED';

export const auctionSetOrdersRelations = relations(
  auctionSetOrders,
  ({ one }) => ({
    auctionSession: one(auctionSessions, {
      fields: [auctionSetOrders.auctionSessionId],
      references: [auctionSessions.id],
    }),
  })
);

export const auctionPlayersRelations = relations(auctionPlayers, ({ one }) => ({
  auctionSession: one(auctionSessions, {
    fields: [auctionPlayers.auctionSessionId],
    references: [auctionSessions.id],
  }),
  player: one(players, {
    fields: [auctionPlayers.playerId],
    references: [players.id],
  }),
}));

export const auctionFranchiseStatesRelations = relations(
  auctionFranchiseStates,
  ({ one }) => ({
    auctionSession: one(auctionSessions, {
      fields: [auctionFranchiseStates.auctionSessionId],
      references: [auctionSessions.id],
    }),
    participant: one(participants, {
      fields: [auctionFranchiseStates.participantId],
      references: [participants.id],
    }),
  })
);

export const gameplayEvents = pgTable(
  'gameplay_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventType: varchar('event_type', { length: 48 }).notNull(),
    gameMode: varchar('game_mode', { length: 24 }),
    aiDifficulty: varchar('ai_difficulty', { length: 16 }),
    aiOpponentCount: integer('ai_opponent_count'),
    roomId: uuid('room_id').references(() => rooms.id, { onDelete: 'set null' }),
    auctionSessionId: uuid('auction_session_id').references(
      () => auctionSessions.id,
      { onDelete: 'set null' }
    ),
    severity: varchar('severity', { length: 16 }).default('info').notNull(),
    message: varchar('message', { length: 300 }).notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown> | null>(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('gameplay_events_type_created_idx').on(
      table.eventType,
      table.createdAt
    ),
    index('gameplay_events_severity_idx').on(table.severity, table.createdAt),
  ]
);

export const userFeedback = pgTable(
  'user_feedback',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    category: varchar('category', { length: 32 }).notNull(),
    description: text('description').notNull(),
    roomCode: varchar('room_code', { length: 12 }),
    gameMode: varchar('game_mode', { length: 24 }),
    status: varchar('status', { length: 24 }).default('new').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index('user_feedback_status_created_idx').on(
      table.status,
      table.createdAt
    ),
  ]
);

export type RoomRow = typeof rooms.$inferSelect;
export type NewRoomRow = typeof rooms.$inferInsert;
export type ParticipantRow = typeof participants.$inferSelect;
export type NewParticipantRow = typeof participants.$inferInsert;
export type PlayerRow = typeof players.$inferSelect;
export type NewPlayerRow = typeof players.$inferInsert;
export type AuctionSessionRow = typeof auctionSessions.$inferSelect;
export type NewAuctionSessionRow = typeof auctionSessions.$inferInsert;
export type AuctionSetOrderRow = typeof auctionSetOrders.$inferSelect;
export type NewAuctionSetOrderRow = typeof auctionSetOrders.$inferInsert;
export type AuctionPlayerRow = typeof auctionPlayers.$inferSelect;
export type NewAuctionPlayerRow = typeof auctionPlayers.$inferInsert;
export type AuctionFranchiseStateRow = typeof auctionFranchiseStates.$inferSelect;
export type NewAuctionFranchiseStateRow = typeof auctionFranchiseStates.$inferInsert;
export type AuctionBidRow = typeof auctionBids.$inferSelect;
export type UnsoldPlayerLogRow = typeof unsoldPlayersLog.$inferSelect;
export type AuctionActivityLogRow = typeof auctionActivityLog.$inferSelect;
export type GameplayEventRow = typeof gameplayEvents.$inferSelect;
export type UserFeedbackRow = typeof userFeedback.$inferSelect;

export type FeedbackCategory =
  | 'gameplay_bug'
  | 'auction_error'
  | 'ui_problem'
  | 'ai_behaviour'
  | 'suggestion'
  | 'general';
export type FeedbackStatus = 'new' | 'reviewed' | 'resolved';
export type GameplayEventType =
  | 'game_mode_selected'
  | 'room_created'
  | 'room_joined'
  | 'auction_started'
  | 'auction_completed'
  | 'player_sold'
  | 'player_unsold'
  | 'session_recovered'
  | 'ai_decision_error'
  | 'application_error';

export type RoomStatus = 'waiting' | 'starting' | 'completed';
export type PlayerCategoryRole =
  | 'Batter'
  | 'Bowler'
  | 'All-rounder'
  | 'Wicketkeeper'
  | 'Spinner';
export type AuctionSessionStatus =
  | 'initializing'
  | 'active'
  | 'paused'
  | 'set_completed'
  | 'completed';
export type AuctionPlayerStatus = 'upcoming' | 'active' | 'sold' | 'unsold';
export type PoolIntroPhase = 'none' | 'briefing' | 'countdown';
export type PoolIntroType = 'marquee' | 'set' | 'reauction';
export type GameMode = 'multiplayer' | 'single_player';
export type AiDifficulty = 'easy' | 'medium' | 'hard';
export type ParticipantStatus = 'active' | 'idle' | 'paused' | 'left' | 'completed';
