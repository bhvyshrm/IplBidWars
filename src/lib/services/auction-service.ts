import { asc, eq } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db';
import {
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
  participants,
  players,
  rooms,
  type AuctionPlayerStatus,
  type AuctionSessionStatus,
  type ParticipantRow,
  type PlayerCategoryRole,
  type PlayerRow,
  type RoomRow,
  type VerifiedPlayerStats,
} from '@/db/schema';
import { getFranchiseById, VALID_FRANCHISE_IDS } from '@/lib/franchises';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import { RoomServiceError } from '@/lib/services/room-service';

type DbExecutor =
  | Parameters<Parameters<AppDatabase['transaction']>[0]>[0]
  | AppDatabase;

const ROLE_SORT_PRIORITY: Record<PlayerCategoryRole, number> = {
  Wicketkeeper: 1,
  Batter: 2,
  'All-rounder': 3,
  Bowler: 4,
};

/**
 * Produces a deterministic, stable auction order from the eligible player pool:
 * highest base-price tier first, then role category, then alphabetical name, then UUID.
 */
export function sortPlayersForAuction(eligiblePlayers: PlayerRow[]): PlayerRow[] {
  return [...eligiblePlayers].sort((a, b) => {
    const priceDiff = Number(b.basePrice) - Number(a.basePrice);
    if (priceDiff !== 0) return priceDiff;

    const roleDiff =
      ROLE_SORT_PRIORITY[a.primaryRole] - ROLE_SORT_PRIORITY[b.primaryRole];
    if (roleDiff !== 0) return roleDiff;

    const nameDiff = a.normalizedName.localeCompare(b.normalizedName);
    if (nameDiff !== 0) return nameDiff;

    return a.id.localeCompare(b.id);
  });
}

export interface SerializedAuctionPlayer {
  auctionPlayerId: string;
  auctionSessionId: string;
  playerId: string;
  sequenceNumber: number;
  basePrice: number;
  status: AuctionPlayerStatus;
  finalSellingPrice: number | null;
  winningFranchiseId: string | null;
  fullName: string;
  nationality: string;
  isOverseas: boolean;
  age: number | null;
  primaryRole: PlayerCategoryRole;
  battingStyle: string;
  bowlingStyle: string | null;
  previousFranchise: string | null;
  profileImageUrl: string | null;
  stats: VerifiedPlayerStats | null;
}

export interface SerializedAuctionFranchiseState {
  id: string;
  auctionSessionId: string;
  franchiseId: string;
  participantId: string;
  managerName: string;
  isOnline: boolean;
  initialPurse: number;
  remainingPurse: number;
  playersPurchased: number;
  remainingSquadSlots: number;
  name: string;
  shortName: string;
  city: string;
  motto: string;
  homeGround: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  accentColor: string;
}

export interface PublicAuctionSessionSnapshot {
  id: string;
  roomId: string;
  roomCode: string;
  roomName: string;
  status: AuctionSessionStatus;
  currentLotSequence: number;
  totalPlayers: number;
  initialPurse: number;
  minSquadSize: number;
  maxSquadSize: number;
  auctionTimerDuration: number;
  bidIncrement: number;
  startedByParticipantId: string | null;
  startedAt: string;
  currentPlayer: SerializedAuctionPlayer | null;
  players: SerializedAuctionPlayer[];
  franchises: SerializedAuctionFranchiseState[];
}

export interface InitializeAuctionOptions {
  /** Test-only hook invoked mid-transaction before final status updates to verify rollback. */
  beforeFinalizeForTest?: () => void | Promise<void>;
}

/**
 * Initializes the auction session, franchise purse/squad states, and ordered
 * auction player pool inside the caller's active database transaction.
 */
export async function initializeAuctionSessionInTx(
  tx: DbExecutor,
  room: RoomRow,
  roomParticipants: ParticipantRow[],
  hostParticipantId: string,
  options?: InitializeAuctionOptions
): Promise<string> {
  // Prevent duplicate initialization if an auction session already exists
  const [existingSession] = await tx
    .select({ id: auctionSessions.id })
    .from(auctionSessions)
    .where(eq(auctionSessions.roomId, room.id));

  if (existingSession) {
    throw new RoomServiceError(
      'ROOM_ALREADY_STARTED',
      'An auction session has already been initialized for this room.',
      409
    );
  }

  for (const participant of roomParticipants) {
    if (
      !participant.selectedFranchise ||
      !VALID_FRANCHISE_IDS.has(participant.selectedFranchise)
    ) {
      throw new RoomServiceError(
        'FRANCHISE_REQUIRED',
        `${participant.displayName} must select a valid franchise before starting.`,
        400
      );
    }
  }

  // Select eligible player pool (available players only)
  const eligiblePlayers = await tx
    .select()
    .from(players)
    .where(eq(players.isAvailable, true));

  if (eligiblePlayers.length === 0) {
    throw new RoomServiceError(
      'EMPTY_PLAYER_POOL',
      'The auction cannot start because no eligible players are available in the player pool.',
      400
    );
  }

  const orderedPlayers = sortPlayersForAuction(eligiblePlayers);

  // Create unique auction session in 'initializing' state
  const [createdSession] = await tx
    .insert(auctionSessions)
    .values({
      roomId: room.id,
      status: 'initializing',
      currentLotSequence: 1,
      totalPlayers: orderedPlayers.length,
      initialPurse: room.virtualPurse,
      minSquadSize: room.minSquadSize,
      maxSquadSize: room.maxSquadSize,
      auctionTimerDuration: room.auctionTimerDuration,
      bidIncrement: room.bidIncrement,
      startedByParticipantId: hostParticipantId,
    })
    .returning();

  // Initialize franchise states from room settings without deducting purse or allocating players
  const franchiseRows = roomParticipants.map((participant) => ({
    auctionSessionId: createdSession.id,
    franchiseId: participant.selectedFranchise as string,
    participantId: participant.id,
    initialPurse: room.virtualPurse.toFixed(2),
    remainingPurse: room.virtualPurse.toFixed(2),
    playersPurchased: 0,
    remainingSquadSlots: room.maxSquadSize,
  }));

  await tx.insert(auctionFranchiseStates).values(franchiseRows);

  // Create auction-specific player records with first player set to 'active'
  const auctionPlayerRows = orderedPlayers.map((player, index) => ({
    auctionSessionId: createdSession.id,
    playerId: player.id,
    sequenceNumber: index + 1,
    basePrice: player.basePrice,
    status: (index === 0 ? 'active' : 'upcoming') as AuctionPlayerStatus,
    finalSellingPrice: null,
    winningFranchiseId: null,
  }));

  await tx.insert(auctionPlayers).values(auctionPlayerRows);

  if (options?.beforeFinalizeForTest) {
    await options.beforeFinalizeForTest();
  }

  // Mark auction session as active
  await tx
    .update(auctionSessions)
    .set({
      status: 'active',
      updatedAt: new Date(),
    })
    .where(eq(auctionSessions.id, createdSession.id));

  return createdSession.id;
}

async function buildSessionSnapshot(
  executor: DbExecutor,
  room: RoomRow
): Promise<PublicAuctionSessionSnapshot | null> {
  const [session] = await executor
    .select()
    .from(auctionSessions)
    .where(eq(auctionSessions.roomId, room.id));

  if (!session) {
    return null;
  }

  const playerEntries = await executor
    .select({
      auctionPlayer: auctionPlayers,
      player: players,
    })
    .from(auctionPlayers)
    .innerJoin(players, eq(auctionPlayers.playerId, players.id))
    .where(eq(auctionPlayers.auctionSessionId, session.id))
    .orderBy(asc(auctionPlayers.sequenceNumber));

  const franchiseEntries = await executor
    .select({
      state: auctionFranchiseStates,
      participant: participants,
    })
    .from(auctionFranchiseStates)
    .innerJoin(
      participants,
      eq(auctionFranchiseStates.participantId, participants.id)
    )
    .where(eq(auctionFranchiseStates.auctionSessionId, session.id))
    .orderBy(asc(participants.joinedAt));

  const serializedPlayers: SerializedAuctionPlayer[] = playerEntries.map(
    ({ auctionPlayer, player }) => ({
      auctionPlayerId: auctionPlayer.id,
      auctionSessionId: auctionPlayer.auctionSessionId,
      playerId: player.id,
      sequenceNumber: auctionPlayer.sequenceNumber,
      basePrice: Number(auctionPlayer.basePrice),
      status: auctionPlayer.status,
      finalSellingPrice:
        auctionPlayer.finalSellingPrice !== null
          ? Number(auctionPlayer.finalSellingPrice)
          : null,
      winningFranchiseId: auctionPlayer.winningFranchiseId ?? null,
      fullName: player.fullName,
      nationality: player.nationality,
      isOverseas: player.isOverseas,
      age: player.age ?? null,
      primaryRole: player.primaryRole,
      battingStyle: player.battingStyle,
      bowlingStyle: player.bowlingStyle ?? null,
      previousFranchise: player.previousFranchise ?? null,
      profileImageUrl: player.profileImageUrl ?? null,
      stats: player.stats ?? null,
    })
  );

  const serializedFranchises: SerializedAuctionFranchiseState[] = franchiseEntries
    .map(({ state, participant }) => {
      const meta = getFranchiseById(state.franchiseId);
      if (!meta) return null;
      return {
        id: state.id,
        auctionSessionId: state.auctionSessionId,
        franchiseId: state.franchiseId,
        participantId: state.participantId,
        managerName: participant.displayName,
        isOnline: participant.isOnline,
        initialPurse: Number(state.initialPurse),
        remainingPurse: Number(state.remainingPurse),
        playersPurchased: state.playersPurchased,
        remainingSquadSlots: state.remainingSquadSlots,
        name: meta.name,
        shortName: meta.shortName,
        city: meta.city,
        motto: meta.motto,
        homeGround: meta.homeGround,
        primaryColor: meta.primaryColor,
        secondaryColor: meta.secondaryColor,
        textColor: meta.textColor,
        accentColor: meta.accentColor,
      };
    })
    .filter((f): f is SerializedAuctionFranchiseState => f !== null);

  const currentPlayer =
    serializedPlayers.find((p) => p.status === 'active') ??
    serializedPlayers.find(
      (p) => p.sequenceNumber === session.currentLotSequence
    ) ??
    serializedPlayers[0] ??
    null;

  return {
    id: session.id,
    roomId: room.id,
    roomCode: room.code,
    roomName: room.name,
    status: session.status,
    currentLotSequence: session.currentLotSequence,
    totalPlayers: session.totalPlayers,
    initialPurse: session.initialPurse,
    minSquadSize: session.minSquadSize,
    maxSquadSize: session.maxSquadSize,
    auctionTimerDuration: session.auctionTimerDuration,
    bidIncrement: Number(session.bidIncrement),
    startedByParticipantId: session.startedByParticipantId,
    startedAt: session.startedAt.toISOString(),
    currentPlayer,
    players: serializedPlayers,
    franchises: serializedFranchises,
  };
}

export async function getAuctionSessionByRoomId(
  roomId: string
): Promise<PublicAuctionSessionSnapshot | null> {
  const db = getDb();
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
  if (!room) {
    throw new RoomServiceError('ROOM_NOT_FOUND', 'Room not found.', 404);
  }
  return buildSessionSnapshot(db, room);
}

export async function getAuctionSessionByRoomCode(
  code: string
): Promise<{
  roomExists: boolean;
  session: PublicAuctionSessionSnapshot | null;
}> {
  const db = getDb();
  const normalizedCode = normalizeRoomCode(code);
  const [room] = await db
    .select()
    .from(rooms)
    .where(eq(rooms.code, normalizedCode));

  if (!room) {
    throw new RoomServiceError(
      'ROOM_NOT_FOUND',
      `No auction room found with code #${normalizedCode}.`,
      404
    );
  }

  const session = await buildSessionSnapshot(db, room);
  return {
    roomExists: true,
    session,
  };
}
