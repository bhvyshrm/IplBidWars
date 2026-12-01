import crypto from 'node:crypto';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { getDb, type AppDatabase } from '@/db';
import {
  auctionBids,
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
  auctionSetOrders,
  participants,
  players,
  rooms,
  unsoldPlayersLog,
  type AuctionPlayerStatus,
  type AuctionSessionRow,
  type AuctionSessionStatus,
  type AuctionSetOrderRow,
  type ParticipantRow,
  type PlayerCategoryRole,
  type PlayerRow,
  type RoomRow,
  type VerifiedPlayerStats,
} from '@/db/schema';
import {
  calculateNextValidBid,
  croresToInr,
  croresToLakhs,
  findNextMainSetCode,
  fisherYatesShuffle,
  getEffectiveRoomRulesVersion,
  getSetMeta,
  inrToCrores,
  isMainSetCode,
  lakhsToCrores,
  MAIN_SET_CODES,
} from '@/lib/auction-rules';
import type { CartoonAvatarConfig } from '@/lib/avatar-system';
import {
  getFranchiseById,
  normalizeFranchiseId,
  VALID_FRANCHISE_IDS,
} from '@/lib/franchises';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import { RoomServiceError } from '@/lib/services/room-service';
import type {
  CompletedSetSummary,
  NextSetSummary,
  SetOrderProgress,
  SetOUnsoldEntry,
} from '@/lib/realtime/auction-types';

type DbExecutor =
  | Parameters<Parameters<AppDatabase['transaction']>[0]>[0]
  | AppDatabase;

function serverShuffle<T>(items: readonly T[]): T[] {
  return fisherYatesShuffle(items, (maxExclusive) =>
    crypto.randomInt(0, maxExclusive)
  );
}

function comparePlayersCatalogOrder(a: PlayerRow, b: PlayerRow): number {
  const codeA = a.playerCode ?? '';
  const codeB = b.playerCode ?? '';
  if (codeA && codeB) {
    const diff = codeA.localeCompare(codeB, undefined, { numeric: true });
    if (diff !== 0) return diff;
  } else if (codeA || codeB) {
    return codeA ? -1 : 1;
  }
  const nameDiff = a.normalizedName.localeCompare(b.normalizedName);
  if (nameDiff !== 0) return nameDiff;
  return a.id.localeCompare(b.id);
}

/**
 * Groups eligible players strictly by set (never mixing sets):
 * - Randomizes ONLY the starting set using server-side Fisher-Yates.
 * - Keeps all remaining unstarted sets in deterministic catalog order until entered.
 */
export function prepareInitialAuctionPlayers(
  eligiblePlayers: PlayerRow[],
  initialSetCode?: string
): {
  startSetCode: string;
  orderedPlayers: PlayerRow[];
  randomizedStartPlayerIds: string[];
} {
  const bySet = new Map<string, PlayerRow[]>();
  for (const player of eligiblePlayers) {
    const code = player.setCode.trim().toUpperCase();
    const list = bySet.get(code) ?? [];
    list.push(player);
    bySet.set(code, list);
  }

  const requestedSet =
    initialSetCode && isMainSetCode(initialSetCode)
      ? initialSetCode.trim().toUpperCase()
      : null;

  const firstMainWithPlayers =
    MAIN_SET_CODES.find((code) => (bySet.get(code)?.length ?? 0) > 0) ?? null;

  const startSetCode =
    requestedSet && (bySet.get(requestedSet)?.length ?? 0) > 0
      ? requestedSet
      : firstMainWithPlayers ??
        eligiblePlayers[0].setCode.trim().toUpperCase();

  const orderedSetCodes: string[] = [startSetCode];
  for (const code of MAIN_SET_CODES) {
    if (code !== startSetCode && bySet.has(code)) {
      orderedSetCodes.push(code);
    }
  }
  for (const code of bySet.keys()) {
    if (!orderedSetCodes.includes(code)) {
      orderedSetCodes.push(code);
    }
  }

  const orderedPlayers: PlayerRow[] = [];
  let randomizedStartPlayerIds: string[] = [];

  for (const code of orderedSetCodes) {
    const group = bySet.get(code) ?? [];
    if (code === startSetCode) {
      const shuffled = serverShuffle(group);
      randomizedStartPlayerIds = shuffled.map((p) => p.id);
      orderedPlayers.push(...shuffled);
    } else {
      orderedPlayers.push(...[...group].sort(comparePlayersCatalogOrder));
    }
  }

  return {
    startSetCode,
    orderedPlayers,
    randomizedStartPlayerIds,
  };
}

/**
 * Produces the initial auction order from the eligible player pool,
 * randomizing the active starting set via Fisher-Yates without mixing sets.
 */
export function sortPlayersForAuction(
  eligiblePlayers: PlayerRow[],
  initialSetCode?: string
): PlayerRow[] {
  if (eligiblePlayers.length === 0) return [];
  return prepareInitialAuctionPlayers(eligiblePlayers, initialSetCode)
    .orderedPlayers;
}

export interface SerializedAuctionPlayer {
  auctionPlayerId: string;
  auctionSessionId: string;
  playerId: string;
  playerCode: string | null;
  setCode: string;
  setCategory: string;
  playerTier: string;
  sequenceNumber: number;
  basePrice: number;
  basePriceInr: number;
  priceTier: string;
  pricingReason: string;
  status: AuctionPlayerStatus;
  finalSellingPrice: number | null;
  finalSellingPriceInr: number | null;
  winningFranchiseId: string | null;
  fullName: string;
  nationality: string;
  isOverseas: boolean;
  age: number | null;
  primaryRole: PlayerCategoryRole;
  battingStyle: string;
  bowlingStyle: string | null;
  cappedStatus: string;
  isCapped: boolean;
  avatarId: string;
  avatarConfig: CartoonAvatarConfig | null;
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
  initialPurseInr: number;
  remainingPurse: number;
  remainingPurseInr: number;
  spentInr: number;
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
  secondaryTextColor: string;
  accentColor: string;
}

export interface SerializedAuctionBid {
  id: string;
  playerId: string;
  franchiseId: string;
  participantId: string;
  bidderUsername: string;
  bidAmount: number;
  bidAmountInr: number;
  previousBidAmount: number | null;
  sequenceInLot: number;
  createdAt: string;
}

export interface PublicAuctionSessionSnapshot {
  id: string;
  roomId: string;
  roomCode: string;
  roomName: string;
  status: AuctionSessionStatus;
  currentSetCode: string | null;
  currentLotSequence: number;
  totalPlayers: number;
  initialPurse: number;
  initialPurseInr: number;
  rulesVersion: string;
  minSquadSize: number;
  maxSquadSize: number;
  auctionTimerDuration: number;
  bidIncrement: number;
  currentBid: number | null;
  currentBidInr: number | null;
  previousBid: number | null;
  previousBidInr: number | null;
  leadingFranchiseId: string | null;
  leadingParticipantId: string | null;
  passedFranchiseIds: string[];
  startedByParticipantId: string | null;
  startedAt: string;
  updatedAt: string;
  currentPlayer: SerializedAuctionPlayer | null;
  players: SerializedAuctionPlayer[];
  franchises: SerializedAuctionFranchiseState[];
  recentBids: SerializedAuctionBid[];
  setOrders: SetOrderProgress[];
  completedSetSummary: CompletedSetSummary | null;
  nextSetSummary: NextSetSummary | null;
  setOUnSoldLog: SetOUnsoldEntry[];
}

export interface InitializeAuctionOptions {
  /** Optional starting set code (A-N, P) chosen by the host when entering a set. */
  initialSetCode?: string;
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
    const normalizedId = normalizeFranchiseId(participant.selectedFranchise);
    if (!normalizedId || !VALID_FRANCHISE_IDS.has(normalizedId)) {
      throw new RoomServiceError(
        'FRANCHISE_REQUIRED',
        `${participant.displayName} must select a valid franchise before starting.`,
        400
      );
    }
  }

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

  const { startSetCode, orderedPlayers, randomizedStartPlayerIds } =
    prepareInitialAuctionPlayers(eligiblePlayers, options?.initialSetCode);

  const initialPurseInr = room.virtualPurseInr || croresToInr(room.virtualPurse);

  const [createdSession] = await tx
    .insert(auctionSessions)
    .values({
      roomId: room.id,
      status: 'initializing',
      currentSetCode: startSetCode,
      currentLotSequence: 1,
      totalPlayers: orderedPlayers.length,
      initialPurse: room.virtualPurse,
      initialPurseInr,
      rulesVersion: getEffectiveRoomRulesVersion(room.rulesVersion),
      minSquadSize: room.minSquadSize,
      maxSquadSize: room.maxSquadSize,
      auctionTimerDuration: room.auctionTimerDuration,
      bidIncrement: room.bidIncrement,
      currentBid: null,
      currentBidInr: null,
      previousBid: null,
      previousBidInr: null,
      leadingFranchiseId: null,
      leadingParticipantId: null,
      passedFranchiseIds: [],
      startedByParticipantId: hostParticipantId,
    })
    .returning();

  const franchiseRows = roomParticipants.map((participant) => {
    const franchiseId =
      normalizeFranchiseId(participant.selectedFranchise) ??
      (participant.selectedFranchise as string);
    return {
      auctionSessionId: createdSession.id,
      franchiseId,
      participantId: participant.id,
      initialPurse: room.virtualPurse.toFixed(2),
      initialPurseInr,
      remainingPurse: room.virtualPurse.toFixed(2),
      remainingPurseInr: initialPurseInr,
      spentInr: 0,
      playersPurchased: 0,
      remainingSquadSlots: room.maxSquadSize,
    };
  });

  await tx.insert(auctionFranchiseStates).values(franchiseRows);

  const auctionPlayerRows = orderedPlayers.map((player, index) => ({
    auctionSessionId: createdSession.id,
    playerId: player.id,
    sequenceNumber: index + 1,
    basePrice: player.basePrice,
    basePriceInr: player.basePriceInr || croresToInr(Number(player.basePrice)),
    status: (index === 0 ? 'active' : 'upcoming') as AuctionPlayerStatus,
    finalSellingPrice: null,
    finalSellingPriceInr: null,
    winningFranchiseId: null,
  }));

  await tx.insert(auctionPlayers).values(auctionPlayerRows);

  await tx.insert(auctionSetOrders).values({
    auctionSessionId: createdSession.id,
    setCode: startSetCode,
    randomizedPlayerIds: randomizedStartPlayerIds,
    currentPosition: 0,
    status: 'active',
  });

  if (options?.beforeFinalizeForTest) {
    await options.beforeFinalizeForTest();
  }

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

  const recentBidRows = await executor
    .select()
    .from(auctionBids)
    .where(eq(auctionBids.auctionSessionId, session.id))
    .orderBy(desc(auctionBids.createdAt), desc(auctionBids.sequenceInLot))
    .limit(40);

  const setORows = await executor
    .select()
    .from(unsoldPlayersLog)
    .where(eq(unsoldPlayersLog.auctionSessionId, session.id))
    .orderBy(desc(unsoldPlayersLog.createdAt));

  const setOrderRows = await executor
    .select()
    .from(auctionSetOrders)
    .where(eq(auctionSetOrders.auctionSessionId, session.id))
    .orderBy(asc(auctionSetOrders.initializedAt));

  const serializedPlayers: SerializedAuctionPlayer[] = playerEntries.map(
    ({ auctionPlayer, player }) => ({
      auctionPlayerId: auctionPlayer.id,
      auctionSessionId: auctionPlayer.auctionSessionId,
      playerId: player.id,
      playerCode: player.playerCode ?? null,
      setCode: player.setCode,
      setCategory: player.setCategory,
      playerTier: player.playerTier,
      sequenceNumber: auctionPlayer.sequenceNumber,
      basePrice: Number(auctionPlayer.basePrice),
      basePriceInr: player.basePriceInr,
      priceTier: player.priceTier,
      pricingReason: player.pricingReason,
      status: auctionPlayer.status,
      finalSellingPrice:
        auctionPlayer.finalSellingPrice !== null
          ? Number(auctionPlayer.finalSellingPrice)
          : null,
      finalSellingPriceInr: auctionPlayer.finalSellingPriceInr ?? null,
      winningFranchiseId: auctionPlayer.winningFranchiseId ?? null,
      fullName: player.fullName,
      nationality: player.nationality,
      isOverseas: player.isOverseas,
      age: player.age ?? null,
      primaryRole: player.primaryRole,
      battingStyle: player.battingStyle,
      bowlingStyle: player.bowlingStyle ?? null,
      cappedStatus: player.cappedStatus,
      isCapped: player.isCapped,
      avatarId: player.avatarId,
      avatarConfig: player.avatarConfig ?? null,
      previousFranchise: player.previousFranchise ?? null,
      profileImageUrl: player.profileImageUrl ?? null,
      stats: player.stats ?? null,
    })
  );

  const participantNameById = new Map(
    franchiseEntries.map(({ participant }) => [
      participant.id,
      participant.displayName,
    ])
  );

  const serializedFranchises: SerializedAuctionFranchiseState[] = franchiseEntries
    .map(({ state, participant }) => {
      const meta = getFranchiseById(state.franchiseId);
      if (!meta) return null;
      const initialPurseInr =
        state.initialPurseInr || croresToInr(Number(state.initialPurse));
      const remainingPurseInr = Math.min(
        state.remainingPurseInr,
        croresToInr(Number(state.remainingPurse))
      );
      const spentInr = Math.max(0, initialPurseInr - remainingPurseInr);
      return {
        id: state.id,
        auctionSessionId: state.auctionSessionId,
        franchiseId: meta.id,
        participantId: state.participantId,
        managerName: participant.displayName,
        isOnline: participant.isOnline,
        initialPurse: inrToCrores(initialPurseInr),
        initialPurseInr,
        remainingPurse: inrToCrores(remainingPurseInr),
        remainingPurseInr,
        spentInr,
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
        secondaryTextColor: meta.secondaryTextColor,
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

  const currentSetCode =
    session.currentSetCode?.toUpperCase() ??
    currentPlayer?.setCode.toUpperCase() ??
    null;

  const setOrders: SetOrderProgress[] = setOrderRows.map((row) => ({
    setCode: row.setCode.toUpperCase(),
    randomizedPlayerIds: row.randomizedPlayerIds,
    currentPosition: row.currentPosition,
    status: row.status === 'completed' ? 'completed' : 'active',
  }));

  const remainingSetsWithUpcoming = new Set<string>();
  for (const p of serializedPlayers) {
    if (p.status === 'upcoming') {
      remainingSetsWithUpcoming.add(p.setCode.toUpperCase());
    }
  }

  let completedSetSummary: CompletedSetSummary | null = null;
  let nextSetSummary: NextSetSummary | null = null;

  if (
    (session.status === 'set_completed' || session.status === 'completed') &&
    currentSetCode
  ) {
    const setPlayers = serializedPlayers.filter(
      (p) => p.setCode.toUpperCase() === currentSetCode
    );
    const meta = getSetMeta(currentSetCode);
    const totalAmountSpentLakhs = setPlayers.reduce(
      (sum, p) =>
        sum +
        (p.status === 'sold' && p.finalSellingPrice !== null
          ? croresToLakhs(p.finalSellingPrice)
          : 0),
      0
    );

    completedSetSummary = {
      setCode: currentSetCode,
      setName: meta?.name ?? `Set ${currentSetCode}`,
      setCategory: meta?.category ?? setPlayers[0]?.setCategory ?? currentSetCode,
      totalPlayers: setPlayers.length,
      soldPlayers: setPlayers.filter((p) => p.status === 'sold').length,
      unsoldPlayers: setPlayers.filter((p) => p.status === 'unsold').length,
      remainingInSet: setPlayers.filter(
        (p) => p.status === 'upcoming' || p.status === 'active'
      ).length,
      remainingInPool: serializedPlayers.filter(
        (p) => p.status === 'upcoming' || p.status === 'active'
      ).length,
      totalAmountSpent: lakhsToCrores(totalAmountSpentLakhs),
    };

    const nextCode = findNextMainSetCode(
      currentSetCode,
      remainingSetsWithUpcoming
    );
    if (nextCode) {
      const nextPlayers = serializedPlayers.filter(
        (p) => p.setCode.toUpperCase() === nextCode
      );
      const nextMeta = getSetMeta(nextCode);
      nextSetSummary = {
        code: nextCode,
        name: nextMeta?.name ?? `Set ${nextCode}`,
        category: nextMeta?.category ?? nextPlayers[0]?.setCategory ?? nextCode,
        playerTier: nextMeta?.playerTier ?? nextPlayers[0]?.playerTier ?? 'Indian',
        totalPlayers: nextPlayers.length,
        remainingPlayers: nextPlayers.filter((p) => p.status === 'upcoming')
          .length,
      };
    }
  }

  return {
    id: session.id,
    roomId: room.id,
    roomCode: room.code,
    roomName: room.name,
    status: session.status,
    currentSetCode,
    currentLotSequence: session.currentLotSequence,
    totalPlayers: session.totalPlayers,
    initialPurse: session.initialPurse,
    initialPurseInr: session.initialPurseInr || croresToInr(session.initialPurse),
    rulesVersion: session.rulesVersion,
    minSquadSize: session.minSquadSize,
    maxSquadSize: session.maxSquadSize,
    auctionTimerDuration: session.auctionTimerDuration,
    bidIncrement: Number(session.bidIncrement),
    currentBid: session.currentBid !== null ? Number(session.currentBid) : null,
    currentBidInr: session.currentBidInr ?? null,
    previousBid: session.previousBid !== null ? Number(session.previousBid) : null,
    previousBidInr: session.previousBidInr ?? null,
    leadingFranchiseId: session.leadingFranchiseId ?? null,
    leadingParticipantId: session.leadingParticipantId ?? null,
    passedFranchiseIds: session.passedFranchiseIds ?? [],
    startedByParticipantId: session.startedByParticipantId,
    startedAt: session.startedAt.toISOString(),
    updatedAt: session.updatedAt.toISOString(),
    currentPlayer,
    players: serializedPlayers,
    franchises: serializedFranchises,
    recentBids: recentBidRows.map((b) => ({
      id: b.id,
      playerId: b.playerId,
      franchiseId: b.franchiseId,
      participantId: b.participantId,
      bidderUsername:
        participantNameById.get(b.participantId) ?? b.franchiseId,
      bidAmount: Number(b.bidAmount),
      bidAmountInr: b.bidAmountInr,
      previousBidAmount:
        b.previousBidAmount !== null ? Number(b.previousBidAmount) : null,
      sequenceInLot: b.sequenceInLot,
      createdAt: b.createdAt.toISOString(),
    })),
    setOrders,
    completedSetSummary,
    nextSetSummary,
    setOUnSoldLog: setORows.map((row) => ({
      playerId: row.playerId,
      playerCode: row.playerCode,
      playerName: row.playerName,
      originalSet: row.originalSet,
      nationality: row.nationality,
      primaryRole: row.primaryRole,
      playerStatus: row.playerStatus,
      basePrice: Number(row.basePrice),
      basePriceInr: row.basePriceInr,
      auctionRemarks: row.auctionRemarks,
      createdAt: row.createdAt.toISOString(),
    })),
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

export interface DbMutationResult {
  ok: true;
  session: PublicAuctionSessionSnapshot;
  resolvedOutcome?: {
    type: 'SOLD' | 'UNSOLD';
    playerId: string;
    playerName: string;
    price: number;
    winningFranchiseId?: string;
    addedToSetO?: boolean;
  };
}

export interface DbMutationError {
  ok: false;
  code: string;
  error: string;
}

export type DbAuctionResult = DbMutationResult | DbMutationError;

function formatCroresText(amount: number): string {
  const lakhs = croresToLakhs(amount);
  if (lakhs < 100 && lakhs > 0) return `₹${lakhs} L`;
  return `₹${(lakhs / 100).toFixed(2)} Cr`;
}

async function resolveCurrentLotInTx(
  tx: DbExecutor,
  session: AuctionSessionRow
): Promise<DbMutationResult['resolvedOutcome']> {
  const [lotRow] = await tx
    .select({
      auctionPlayer: auctionPlayers,
      player: players,
    })
    .from(auctionPlayers)
    .innerJoin(players, eq(auctionPlayers.playerId, players.id))
    .where(
      and(
        eq(auctionPlayers.auctionSessionId, session.id),
        eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
      )
    )
    .for('update');

  if (!lotRow || lotRow.auctionPlayer.status !== 'active') {
    return undefined;
  }

  const { auctionPlayer, player } = lotRow;

  if (session.leadingFranchiseId && session.currentBid !== null) {
    const finalPriceInr =
      session.currentBidInr ?? croresToInr(Number(session.currentBid));
    const finalPrice = inrToCrores(finalPriceInr);

    // Atomic transition guard prevents duplicate purse deductions if retried
    const transitioned = await tx
      .update(auctionPlayers)
      .set({
        status: 'sold',
        finalSellingPrice: finalPrice.toFixed(2),
        finalSellingPriceInr: finalPriceInr,
        winningFranchiseId: session.leadingFranchiseId,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(auctionPlayers.id, auctionPlayer.id),
          eq(auctionPlayers.status, 'active')
        )
      )
      .returning({ id: auctionPlayers.id });

    if (transitioned.length === 0) {
      return undefined;
    }

    const [winnerState] = await tx
      .select()
      .from(auctionFranchiseStates)
      .where(
        and(
          eq(auctionFranchiseStates.auctionSessionId, session.id),
          eq(auctionFranchiseStates.franchiseId, session.leadingFranchiseId)
        )
      )
      .for('update');

    if (winnerState) {
      const currentRemainingInr = Math.min(
        winnerState.remainingPurseInr,
        croresToInr(Number(winnerState.remainingPurse))
      );
      if (currentRemainingInr < finalPriceInr) {
        throw new RoomServiceError(
          'INSUFFICIENT_PURSE',
          'Winning franchise does not have sufficient purse for this sale.',
          409
        );
      }
      const nextRemainingInr = currentRemainingInr - finalPriceInr;
      const nextSpentInr = Math.max(
        0,
        winnerState.initialPurseInr - nextRemainingInr
      );
      const nextPurseCrores = inrToCrores(nextRemainingInr);
      await tx
        .update(auctionFranchiseStates)
        .set({
          remainingPurse: nextPurseCrores.toFixed(2),
          remainingPurseInr: nextRemainingInr,
          spentInr: nextSpentInr,
          playersPurchased: winnerState.playersPurchased + 1,
          remainingSquadSlots: Math.max(0, winnerState.remainingSquadSlots - 1),
          updatedAt: new Date(),
        })
        .where(eq(auctionFranchiseStates.id, winnerState.id));
    }

    await tx
      .update(auctionSessions)
      .set({ updatedAt: new Date() })
      .where(eq(auctionSessions.id, session.id));

    return {
      type: 'SOLD',
      playerId: player.id,
      playerName: player.fullName,
      price: finalPrice,
      winningFranchiseId: session.leadingFranchiseId,
    };
  }

  // Unsold outcome (atomic transition guard, zero purse deduction)
  const unsoldTransitioned = await tx
    .update(auctionPlayers)
    .set({
      status: 'unsold',
      finalSellingPrice: null,
      finalSellingPriceInr: null,
      winningFranchiseId: null,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(auctionPlayers.id, auctionPlayer.id),
        eq(auctionPlayers.status, 'active')
      )
    )
    .returning({ id: auctionPlayers.id });

  if (unsoldTransitioned.length === 0) {
    return undefined;
  }

  let addedToSetO = false;
  // PDF Rule: Record only main-pool CAPPED players marked Unsold; exclude uncapped players.
  if (player.isCapped && player.cappedStatus === 'Capped' && player.setCode !== 'O') {
    const insertedSetO = await tx
      .insert(unsoldPlayersLog)
      .values({
        auctionSessionId: session.id,
        playerId: player.id,
        playerCode: player.playerCode ?? `PLR-${player.id.slice(0, 8)}`,
        playerName: player.fullName,
        originalSet: player.setCode,
        nationality: player.nationality,
        primaryRole: player.primaryRole,
        playerStatus: player.cappedStatus,
        basePrice: auctionPlayer.basePrice,
        basePriceInr: player.basePriceInr,
        auctionRemarks: `Marked Unsold at base price ${formatCroresText(
          Number(auctionPlayer.basePrice)
        )} (Original Set ${player.setCode}).`,
      })
      .onConflictDoNothing({
        target: [unsoldPlayersLog.auctionSessionId, unsoldPlayersLog.playerId],
      })
      .returning({ id: unsoldPlayersLog.id });

    addedToSetO = insertedSetO.length > 0;
  }

  await tx
    .update(auctionSessions)
    .set({ updatedAt: new Date() })
    .where(eq(auctionSessions.id, session.id));

  return {
    type: 'UNSOLD',
    playerId: player.id,
    playerName: player.fullName,
    price: 0,
    addedToSetO,
  };
}

export async function placeBidInSession(
  roomId: string,
  participantId: string,
  expectedAmount?: number
): Promise<DbAuctionResult> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Auction room not found.' };
    }

    const [session] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!session) {
      return {
        ok: false,
        code: 'AUCTION_NOT_INITIALIZED',
        error: 'Auction session has not been initialized.',
      };
    }

    if (session.status !== 'active') {
      return {
        ok: false,
        code: 'LOT_NOT_ACTIVE',
        error:
          session.status === 'paused'
            ? 'Auction is currently paused by the host.'
            : 'Bidding is closed for the current auction.',
      };
    }

    const [participant] = await tx
      .select()
      .from(participants)
      .where(
        and(eq(participants.id, participantId), eq(participants.roomId, roomId))
      );

    if (!participant) {
      return {
        ok: false,
        code: 'UNAUTHORIZED',
        error: 'You are not a participant in this room.',
      };
    }

    if (!participant.isOnline) {
      return {
        ok: false,
        code: 'PARTICIPANT_DISCONNECTED',
        error: 'Disconnected participants cannot place bids. Reconnecting...',
      };
    }

    const [franchiseState] = await tx
      .select()
      .from(auctionFranchiseStates)
      .where(
        and(
          eq(auctionFranchiseStates.auctionSessionId, session.id),
          eq(auctionFranchiseStates.participantId, participantId)
        )
      )
      .for('update');

    if (!franchiseState) {
      return {
        ok: false,
        code: 'NO_FRANCHISE',
        error: 'You must control a franchise to place a bid.',
      };
    }

    const passed = session.passedFranchiseIds ?? [];
    if (passed.includes(franchiseState.franchiseId)) {
      return {
        ok: false,
        code: 'ALREADY_PASSED',
        error: 'You passed on this player and cannot re-enter this lot.',
      };
    }

    if (session.leadingFranchiseId === franchiseState.franchiseId) {
      return {
        ok: false,
        code: 'ALREADY_LEADING',
        error: 'Your franchise already holds the highest bid.',
      };
    }

    const [lotRow] = await tx
      .select({
        auctionPlayer: auctionPlayers,
        player: players,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, session.id),
          eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
        )
      )
      .for('update');

    if (!lotRow || lotRow.auctionPlayer.status !== 'active') {
      return {
        ok: false,
        code: 'LOT_NOT_ACTIVE',
        error: 'Bidding is closed for the current player lot.',
      };
    }

    if (franchiseState.remainingSquadSlots <= 0) {
      return {
        ok: false,
        code: 'SQUAD_FULL',
        error: `Your squad is full (${session.maxSquadSize}/${session.maxSquadSize}).`,
      };
    }

    if (lotRow.player.isOverseas) {
      const [overseasRow] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(auctionPlayers)
        .innerJoin(players, eq(auctionPlayers.playerId, players.id))
        .where(
          and(
            eq(auctionPlayers.auctionSessionId, session.id),
            eq(auctionPlayers.winningFranchiseId, franchiseState.franchiseId),
            eq(auctionPlayers.status, 'sold'),
            eq(players.isOverseas, true)
          )
        );
      if (Number(overseasRow?.count ?? 0) >= 8) {
        return {
          ok: false,
          code: 'OVERSEAS_LIMIT',
          error: 'Overseas limit reached (8/8).',
        };
      }
    }

    const currentBidNum =
      session.currentBid !== null ? Number(session.currentBid) : null;
    const basePriceNum = Number(lotRow.auctionPlayer.basePrice);
    const requiredBid = calculateNextValidBid(currentBidNum, basePriceNum);

    if (
      expectedAmount !== undefined &&
      croresToLakhs(expectedAmount) !== croresToLakhs(requiredBid)
    ) {
      return {
        ok: false,
        code: 'STALE_BID',
        error: `Bid updated! Next valid bid is ${formatCroresText(requiredBid)}.`,
      };
    }

    const requiredBidInr = croresToInr(requiredBid);
    const availablePurseInr = Math.min(
      franchiseState.remainingPurseInr,
      croresToInr(Number(franchiseState.remainingPurse))
    );
    if (availablePurseInr < requiredBidInr) {
      const remainingPurseNum = inrToCrores(availablePurseInr);
      return {
        ok: false,
        code: 'INSUFFICIENT_PURSE',
        error: `Insufficient purse! Need ${formatCroresText(
          requiredBid
        )}, remaining ${formatCroresText(remainingPurseNum)}.`,
      };
    }

    const [bidCountRow] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(auctionBids)
      .where(eq(auctionBids.auctionPlayerId, lotRow.auctionPlayer.id));

    const nextSeqInLot = Number(bidCountRow?.count ?? 0) + 1;

    await tx.insert(auctionBids).values({
      auctionSessionId: session.id,
      auctionPlayerId: lotRow.auctionPlayer.id,
      playerId: lotRow.player.id,
      franchiseId: franchiseState.franchiseId,
      participantId,
      bidAmount: requiredBid.toFixed(2),
      bidAmountInr: requiredBidInr,
      previousBidAmount: session.currentBid,
      sequenceInLot: nextSeqInLot,
    });

    await tx
      .update(auctionSessions)
      .set({
        previousBid: session.currentBid,
        previousBidInr: session.currentBidInr,
        currentBid: requiredBid.toFixed(2),
        currentBidInr: requiredBidInr,
        leadingFranchiseId: franchiseState.franchiseId,
        leadingParticipantId: participantId,
        updatedAt: new Date(),
      })
      .where(eq(auctionSessions.id, session.id));

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  });
}

export async function passLotInSession(
  roomId: string,
  participantId: string
): Promise<DbAuctionResult> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
    }

    const [session] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!session || session.status !== 'active') {
      return {
        ok: false,
        code: 'LOT_NOT_ACTIVE',
        error: 'You can only pass while bidding is active.',
      };
    }

    const [lotRow] = await tx
      .select({
        auctionPlayer: auctionPlayers,
        player: players,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, session.id),
          eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
        )
      )
      .for('update');

    if (!lotRow || lotRow.auctionPlayer.status !== 'active') {
      return {
        ok: false,
        code: 'LOT_NOT_ACTIVE',
        error: 'Bidding is closed for the current player.',
      };
    }

    const allFranchises = await tx
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.auctionSessionId, session.id));

    const caller = allFranchises.find((f) => f.participantId === participantId);
    if (!caller) {
      return {
        ok: false,
        code: 'NO_FRANCHISE',
        error: 'You must control a franchise to pass.',
      };
    }

    if (session.leadingFranchiseId === caller.franchiseId) {
      return {
        ok: false,
        code: 'CANNOT_PASS_LEADING',
        error: 'You cannot pass while holding the leading bid.',
      };
    }

    const passed = session.passedFranchiseIds ?? [];
    if (passed.includes(caller.franchiseId)) {
      return {
        ok: false,
        code: 'ALREADY_PASSED',
        error: 'You have already passed on this player.',
      };
    }

    const nextPassed = [...passed, caller.franchiseId];
    await tx
      .update(auctionSessions)
      .set({
        passedFranchiseIds: nextPassed,
        updatedAt: new Date(),
      })
      .where(eq(auctionSessions.id, session.id));

    const updatedSession: AuctionSessionRow = {
      ...session,
      passedFranchiseIds: nextPassed,
    };

    // Check if all other eligible franchises have passed
    const overseasCountByFranchise = new Map<string, number>();
    if (lotRow.player.isOverseas) {
      const soldOverseas = await tx
        .select({ winningFranchiseId: auctionPlayers.winningFranchiseId })
        .from(auctionPlayers)
        .innerJoin(players, eq(auctionPlayers.playerId, players.id))
        .where(
          and(
            eq(auctionPlayers.auctionSessionId, session.id),
            eq(auctionPlayers.status, 'sold'),
            eq(players.isOverseas, true)
          )
        );
      for (const row of soldOverseas) {
        if (row.winningFranchiseId) {
          overseasCountByFranchise.set(
            row.winningFranchiseId,
            (overseasCountByFranchise.get(row.winningFranchiseId) ?? 0) + 1
          );
        }
      }
    }

    const eligibleOthers = allFranchises.filter((f) => {
      if (f.franchiseId === session.leadingFranchiseId) return false;
      if (f.remainingSquadSlots <= 0) return false;
      if (
        lotRow.player.isOverseas &&
        (overseasCountByFranchise.get(f.franchiseId) ?? 0) >= 8
      ) {
        return false;
      }
      return true;
    });

    let resolvedOutcome: DbMutationResult['resolvedOutcome'];
    if (eligibleOthers.every((f) => nextPassed.includes(f.franchiseId))) {
      resolvedOutcome = await resolveCurrentLotInTx(tx, updatedSession);
    }

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot, resolvedOutcome };
  });
}

export async function resolveCurrentLotInSession(
  roomId: string
): Promise<DbAuctionResult> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
    }

    const [session] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!session) {
      return {
        ok: false,
        code: 'AUCTION_NOT_INITIALIZED',
        error: 'Auction session not found.',
      };
    }

    const resolvedOutcome = await resolveCurrentLotInTx(tx, session);
    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot, resolvedOutcome };
  });
}

/**
 * Ensures a persisted Fisher-Yates randomized order exists for `setCode` in `auction_set_orders`.
 * If already initialized, returns the existing persisted order without re-randomizing.
 * Otherwise shuffles only the eligible `upcoming` players in `setCode`, persists the order,
 * and updates their `sequenceNumber`s atomically within the set's contiguous sequence slots.
 */
async function initializeSetOrderInTx(
  tx: DbExecutor,
  sessionId: string,
  rawSetCode: string
): Promise<AuctionSetOrderRow | null> {
  const setCode = rawSetCode.trim().toUpperCase();

  const [existingOrder] = await tx
    .select()
    .from(auctionSetOrders)
    .where(
      and(
        eq(auctionSetOrders.auctionSessionId, sessionId),
        eq(auctionSetOrders.setCode, setCode)
      )
    );

  if (existingOrder) {
    return existingOrder;
  }

  const upcomingInSet = await tx
    .select({
      auctionPlayer: auctionPlayers,
      player: players,
    })
    .from(auctionPlayers)
    .innerJoin(players, eq(auctionPlayers.playerId, players.id))
    .where(
      and(
        eq(auctionPlayers.auctionSessionId, sessionId),
        eq(auctionPlayers.status, 'upcoming'),
        eq(players.setCode, setCode)
      )
    )
    .orderBy(asc(auctionPlayers.sequenceNumber));

  if (upcomingInSet.length === 0) {
    return null;
  }

  const slots = upcomingInSet
    .map((r) => r.auctionPlayer.sequenceNumber)
    .sort((a, b) => a - b);
  const shuffled = serverShuffle(upcomingInSet);

  // Two-phase sequence reassignment avoids transient unique index collisions
  for (let i = 0; i < shuffled.length; i++) {
    await tx
      .update(auctionPlayers)
      .set({
        sequenceNumber: 1_000_000 + slots[i],
        updatedAt: new Date(),
      })
      .where(eq(auctionPlayers.id, shuffled[i].auctionPlayer.id));
  }

  for (let i = 0; i < shuffled.length; i++) {
    await tx
      .update(auctionPlayers)
      .set({
        sequenceNumber: slots[i],
        updatedAt: new Date(),
      })
      .where(eq(auctionPlayers.id, shuffled[i].auctionPlayer.id));
  }

  const [createdOrder] = await tx
    .insert(auctionSetOrders)
    .values({
      auctionSessionId: sessionId,
      setCode,
      randomizedPlayerIds: shuffled.map((r) => r.player.id),
      currentPosition: 0,
      status: 'active',
    })
    .returning();

  return createdOrder;
}

export async function advanceNextPlayerInSession(
  roomId: string,
  participantId: string
): Promise<DbAuctionResult> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
    }

    if (room.hostParticipantId !== participantId) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        error: 'Only the room host can advance to the next player.',
      };
    }

    const [session] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!session) {
      return {
        ok: false,
        code: 'AUCTION_NOT_INITIALIZED',
        error: 'Auction session not found.',
      };
    }

    // Idempotent return if this set or entire auction already transitioned
    if (session.status === 'set_completed' || session.status === 'completed') {
      const snapshot = (await buildSessionSnapshot(tx, room))!;
      return { ok: true, session: snapshot };
    }

    const [currentLotRow] = await tx
      .select({
        auctionPlayer: auctionPlayers,
        player: players,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, session.id),
          eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
        )
      )
      .for('update');

    if (currentLotRow && currentLotRow.auctionPlayer.status === 'active') {
      return {
        ok: false,
        code: 'LOT_STILL_OPEN',
        error: 'Finish the current player lot before moving to the next player.',
      };
    }

    const activeSetCode = (
      session.currentSetCode ??
      currentLotRow?.player.setCode ??
      'A'
    )
      .trim()
      .toUpperCase();

    const setOrder = await initializeSetOrderInTx(tx, session.id, activeSetCode);

    const upcomingInCurrentSet = await tx
      .select({
        auctionPlayer: auctionPlayers,
        player: players,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, session.id),
          eq(auctionPlayers.status, 'upcoming'),
          eq(players.setCode, activeSetCode)
        )
      )
      .orderBy(asc(auctionPlayers.sequenceNumber));

    let nextInSet:
      | { auctionPlayer: typeof auctionPlayers.$inferSelect; player: PlayerRow }
      | undefined;
    let nextPosition = 0;

    if (setOrder && upcomingInCurrentSet.length > 0) {
      const upcomingByPlayerId = new Map(
        upcomingInCurrentSet.map((row) => [row.player.id, row])
      );
      for (let idx = 0; idx < setOrder.randomizedPlayerIds.length; idx++) {
        const pid = setOrder.randomizedPlayerIds[idx];
        const match = upcomingByPlayerId.get(pid);
        if (match) {
          nextInSet = match;
          nextPosition = idx;
          break;
        }
      }
    }

    if (!nextInSet && upcomingInCurrentSet.length > 0) {
      nextInSet = upcomingInCurrentSet[0];
    }

    if (nextInSet) {
      await tx
        .update(auctionPlayers)
        .set({ status: 'active', updatedAt: new Date() })
        .where(eq(auctionPlayers.id, nextInSet.auctionPlayer.id));

      if (setOrder) {
        await tx
          .update(auctionSetOrders)
          .set({ currentPosition: nextPosition, status: 'active' })
          .where(eq(auctionSetOrders.id, setOrder.id));
      }

      await tx
        .update(auctionSessions)
        .set({
          status: 'active',
          currentSetCode: activeSetCode,
          currentLotSequence: nextInSet.auctionPlayer.sequenceNumber,
          currentBid: null,
          currentBidInr: null,
          previousBid: null,
          previousBidInr: null,
          leadingFranchiseId: null,
          leadingParticipantId: null,
          passedFranchiseIds: [],
          updatedAt: new Date(),
        })
        .where(eq(auctionSessions.id, session.id));
    } else {
      // Every eligible player in the active set has been processed
      if (setOrder) {
        await tx
          .update(auctionSetOrders)
          .set({
            status: 'completed',
            completedAt: new Date(),
          })
          .where(eq(auctionSetOrders.id, setOrder.id));
      }

      const [anyRemainingOverall] = await tx
        .select({ id: auctionPlayers.id })
        .from(auctionPlayers)
        .where(
          and(
            eq(auctionPlayers.auctionSessionId, session.id),
            eq(auctionPlayers.status, 'upcoming')
          )
        )
        .limit(1);

      if (!anyRemainingOverall) {
        await tx
          .update(auctionSessions)
          .set({
            status: 'completed',
            currentSetCode: activeSetCode,
            completedAt: new Date(),
            currentBid: null,
            currentBidInr: null,
            previousBid: null,
            previousBidInr: null,
            leadingFranchiseId: null,
            leadingParticipantId: null,
            passedFranchiseIds: [],
            updatedAt: new Date(),
          })
          .where(eq(auctionSessions.id, session.id));

        await tx
          .update(rooms)
          .set({ status: 'completed', updatedAt: new Date() })
          .where(eq(rooms.id, room.id));
      } else {
        // Pause progression in `set_completed` until authorized host starts the next set
        await tx
          .update(auctionSessions)
          .set({
            status: 'set_completed',
            currentSetCode: activeSetCode,
            currentBid: null,
            currentBidInr: null,
            previousBid: null,
            previousBidInr: null,
            leadingFranchiseId: null,
            leadingParticipantId: null,
            passedFranchiseIds: [],
            updatedAt: new Date(),
          })
          .where(eq(auctionSessions.id, session.id));
      }
    }

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  });
}

export async function reauctionLotInSession(
  roomId: string,
  participantId: string
): Promise<DbAuctionResult> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
    }

    if (room.hostParticipantId !== participantId) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        error: 'Only the room host can re-auction an unsold player.',
      };
    }

    const [session] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!session) {
      return {
        ok: false,
        code: 'AUCTION_NOT_INITIALIZED',
        error: 'Auction session not found.',
      };
    }

    const [currentLot] = await tx
      .select()
      .from(auctionPlayers)
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, session.id),
          eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
        )
      )
      .for('update');

    if (!currentLot || currentLot.status !== 'unsold') {
      return {
        ok: false,
        code: 'INVALID_STATE',
        error: 'Only an unsold player can be re-auctioned.',
      };
    }

    await tx
      .update(auctionPlayers)
      .set({ status: 'active', updatedAt: new Date() })
      .where(eq(auctionPlayers.id, currentLot.id));

    await tx
      .delete(unsoldPlayersLog)
      .where(
        and(
          eq(unsoldPlayersLog.auctionSessionId, session.id),
          eq(unsoldPlayersLog.playerId, currentLot.playerId)
        )
      );

    await tx
      .update(auctionSessions)
      .set({
        status: 'active',
        currentBid: null,
        currentBidInr: null,
        previousBid: null,
        previousBidInr: null,
        leadingFranchiseId: null,
        leadingParticipantId: null,
        passedFranchiseIds: [],
        updatedAt: new Date(),
      })
      .where(eq(auctionSessions.id, session.id));

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  });
}

export async function setPausedInSession(
  roomId: string,
  participantId: string,
  paused: boolean
): Promise<DbAuctionResult> {
  const db = getDb();

  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
    }

    if (room.hostParticipantId !== participantId) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        error: 'Only the room host can pause or resume the auction.',
      };
    }

    const [session] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!session) {
      return {
        ok: false,
        code: 'AUCTION_NOT_INITIALIZED',
        error: 'Auction session not found.',
      };
    }

    if (paused && session.status === 'active') {
      await tx
        .update(auctionSessions)
        .set({ status: 'paused', updatedAt: new Date() })
        .where(eq(auctionSessions.id, session.id));
    } else if (!paused && session.status === 'paused') {
      await tx
        .update(auctionSessions)
        .set({ status: 'active', updatedAt: new Date() })
        .where(eq(auctionSessions.id, session.id));
    } else {
      return {
        ok: false,
        code: 'INVALID_STATE',
        error: paused
          ? 'Auction can only be paused while bidding is active.'
          : 'Auction is not paused.',
      };
    }

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  });
}

/**
 * Host-only action to enter a specific main auction set (A-N, P) during an active session.
 * Rejects completed sets (read-only), Set O, and mid-bid switches when bids are active.
 */
export async function enterSetInSession(
  roomId: string,
  participantId: string,
  rawSetCode: string
): Promise<DbAuctionResult> {
  const setCode = rawSetCode.trim().toUpperCase();
  if (!isMainSetCode(setCode)) {
    return {
      ok: false,
      code: 'INVALID_SET_CODE',
      error:
        setCode === 'O'
          ? 'Set O is the dynamic Unsold Players log and cannot be entered as a standard auction set.'
          : `Invalid auction set "${rawSetCode}".`,
    };
  }

  const db = getDb();
  return db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
    }

    if (room.hostParticipantId !== participantId) {
      return {
        ok: false,
        code: 'FORBIDDEN',
        error: 'Only the room host can enter an auction set.',
      };
    }

    const [session] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!session) {
      return {
        ok: false,
        code: 'AUCTION_NOT_INITIALIZED',
        error: 'Auction session has not been initialized.',
      };
    }

    if (session.status === 'completed') {
      return {
        ok: false,
        code: 'AUCTION_COMPLETED',
        error: 'This auction is already completed and results are read-only.',
      };
    }

    const allLots = await tx
      .select({
        auctionPlayer: auctionPlayers,
        player: players,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(eq(auctionPlayers.auctionSessionId, session.id))
      .orderBy(asc(auctionPlayers.sequenceNumber));

    const currentLot = allLots.find(
      (row) => row.auctionPlayer.sequenceNumber === session.currentLotSequence
    );

    if (
      currentLot &&
      currentLot.auctionPlayer.status === 'active' &&
      currentLot.player.setCode.toUpperCase() === setCode
    ) {
      const snapshot = (await buildSessionSnapshot(tx, room))!;
      return { ok: true, session: snapshot };
    }

    const setLots = allLots.filter(
      (row) => row.player.setCode.toUpperCase() === setCode
    );
    if (setLots.length === 0) {
      return {
        ok: false,
        code: 'SET_EMPTY',
        error: `No players found in Set ${setCode}.`,
      };
    }

    const nextInSet = setLots.find(
      (row) => row.auctionPlayer.status === 'upcoming'
    );
    if (!nextInSet) {
      return {
        ok: false,
        code: 'SET_COMPLETED',
        error: `Set ${setCode} is already completed. Results are read-only.`,
      };
    }

    if (
      currentLot &&
      currentLot.auctionPlayer.status === 'active' &&
      session.currentBid !== null
    ) {
      return {
        ok: false,
        code: 'BIDDING_IN_PROGRESS',
        error:
          'Complete or resolve the current active bidding lot before switching to another set.',
      };
    }

    if (currentLot && currentLot.auctionPlayer.status === 'active') {
      await tx
        .update(auctionPlayers)
        .set({ status: 'upcoming', updatedAt: new Date() })
        .where(eq(auctionPlayers.id, currentLot.auctionPlayer.id));
    }

    const setOrder = await initializeSetOrderInTx(tx, session.id, setCode);

    const upcomingInTargetSet = await tx
      .select({
        auctionPlayer: auctionPlayers,
        player: players,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, session.id),
          eq(auctionPlayers.status, 'upcoming'),
          eq(players.setCode, setCode)
        )
      )
      .orderBy(asc(auctionPlayers.sequenceNumber));

    let chosenLot = upcomingInTargetSet[0];
    let chosenPosition = 0;

    if (setOrder && upcomingInTargetSet.length > 0) {
      const byPlayerId = new Map(
        upcomingInTargetSet.map((row) => [row.player.id, row])
      );
      for (let idx = 0; idx < setOrder.randomizedPlayerIds.length; idx++) {
        const match = byPlayerId.get(setOrder.randomizedPlayerIds[idx]);
        if (match) {
          chosenLot = match;
          chosenPosition = idx;
          break;
        }
      }
    }

    if (!chosenLot) {
      return {
        ok: false,
        code: 'SET_COMPLETED',
        error: `Set ${setCode} is already completed. Results are read-only.`,
      };
    }

    await tx
      .update(auctionPlayers)
      .set({ status: 'active', updatedAt: new Date() })
      .where(eq(auctionPlayers.id, chosenLot.auctionPlayer.id));

    if (setOrder) {
      await tx
        .update(auctionSetOrders)
        .set({ currentPosition: chosenPosition, status: 'active' })
        .where(eq(auctionSetOrders.id, setOrder.id));
    }

    await tx
      .update(auctionSessions)
      .set({
        status: 'active',
        currentSetCode: setCode,
        currentLotSequence: chosenLot.auctionPlayer.sequenceNumber,
        currentBid: null,
        currentBidInr: null,
        previousBid: null,
        previousBidInr: null,
        leadingFranchiseId: null,
        leadingParticipantId: null,
        passedFranchiseIds: [],
        updatedAt: new Date(),
      })
      .where(eq(auctionSessions.id, session.id));

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  });
}
