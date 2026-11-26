import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  integer,
  boolean,
  numeric,
  timestamp,
  uniqueIndex,
  index,
  check,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';

export const roomStatusEnum = pgEnum('room_status', [
  'waiting',
  'starting',
  'completed',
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
    virtualPurse: integer('virtual_purse').default(120).notNull(),
    minSquadSize: integer('min_squad_size').default(15).notNull(),
    maxSquadSize: integer('max_squad_size').default(25).notNull(),
    auctionTimerDuration: integer('auction_timer_duration').default(15).notNull(),
    bidIncrement: numeric('bid_increment', { precision: 6, scale: 2 })
      .default('0.50')
      .notNull(),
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
      'rooms_squad_bounds_check',
      sql`${table.minSquadSize} >= 11 AND ${table.maxSquadSize} <= 30 AND ${table.minSquadSize} < ${table.maxSquadSize}`
    ),
    check(
      'rooms_timer_check',
      sql`${table.auctionTimerDuration} >= 5 AND ${table.auctionTimerDuration} <= 120`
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
    isHost: boolean('is_host').default(false).notNull(),
    isOnline: boolean('is_online').default(true).notNull(),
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

export const roomsRelations = relations(rooms, ({ many }) => ({
  participants: many(participants),
}));

export const participantsRelations = relations(participants, ({ one }) => ({
  room: one(rooms, {
    fields: [participants.roomId],
    references: [rooms.id],
  }),
}));

export type RoomRow = typeof rooms.$inferSelect;
export type NewRoomRow = typeof rooms.$inferInsert;
export type ParticipantRow = typeof participants.$inferSelect;
export type NewParticipantRow = typeof participants.$inferInsert;
export type RoomStatus = 'waiting' | 'starting' | 'completed';
