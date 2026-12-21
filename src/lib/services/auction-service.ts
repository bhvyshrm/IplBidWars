import crypto from 'node:crypto';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { runDbOperation, type AppDatabase } from '@/db';
import {
  auctionActivityLog,
  auctionBids,
  auctionEvents,
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
  auctionSetOrders,
  participants,
  players,
  rooms,
  unsoldPlayersLog,
  type AiDifficulty,
  type AuctionActivityMetadata,
  type AuctionEventType,
  type AuctionFranchiseStateRow,
  type AuctionPlayerStatus,
  type AuctionSessionRow,
  type AuctionSessionStatus,
  type AuctionSetOrderRow,
  type GameMode,
  type ParticipantRow,
  type PlayerAuctionTier,
  type PlayerCategoryRole,
  type PlayerRow,
  type PoolIntroPhase,
  type PoolIntroType,
  type RoomRow,
  type SessionAiStrategyState,
  type VerifiedPlayerStats,
} from '@/db/schema';
import {
  calculateNextValidBid,
  compareSequentialPlayerOrder,
  croresToInr,
  croresToLakhs,
  findNextMainSetCode,
  formatCroresShort,
  getEffectiveRoomRulesVersion,
  getNextBidIncrement,
  getSetMeta,
  inrToCrores,
  isAuctionRoundSetCode,
  isMainSetCode,
  isMarqueeSetCode,
  lakhsToCrores,
  MAIN_SET_CODES,
  MARQUEE_SET_CODE,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import type { CartoonAvatarConfig } from '@/lib/avatar-system';
import {
  getFranchiseById,
  normalizeFranchiseId,
  VALID_FRANCHISE_IDS,
} from '@/lib/franchises';
import { verifySessionTokenHash } from '@/lib/auth/guest-session';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import { RoomServiceError } from '@/lib/services/room-service';
import {
  computeAiResponseSchedule,
  pickNextEligibleAiFranchise,
} from '@/lib/ai/ai-scheduler';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { getPublicFranchisePersonality } from '@/lib/ai/franchise-personalities';
import { PlayerEvaluationService } from '@/lib/ai/player-evaluation-service';
import { PlayerScarcityService } from '@/lib/ai/player-scarcity-service';
import { generateSessionAiStrategyState } from '@/lib/ai/session-strategy';
import { SquadAnalysisService } from '@/lib/ai/squad-analysis-service';
import type {
  AuctionActivityItem,
  AuctionActivityType,
  AuctionEventItem,
  CompletedSetSummary,
  NextSetSummary,
  SetOrderProgress,
  SetOUnsoldEntry,
  SoloAiInsight,
} from '@/lib/realtime/auction-types';

export type DbExecutor =
  | Parameters<Parameters<AppDatabase['transaction']>[0]>[0]
  | AppDatabase;

/**
 * Groups eligible players strictly by set/category (never mixing sets or shuffling):
 * - Preserves each category's designated players in strict ascending player-number order
 *   (e.g. IPL-A-001, IPL-A-002, IPL-A-003...).
 * - When opening with the Marquee round, places Marquee players first in their sequential order,
 *   followed by regular sets A through P in ascending player-number order.
 */
export function prepareInitialAuctionPlayers(
  eligiblePlayers: PlayerRow[],
  initialSetCode?: string,
  options?: { enableMarqueeOpeningRound?: boolean }
): {
  startSetCode: string;
  orderedPlayers: PlayerRow[];
  randomizedStartPlayerIds: string[];
} {
  const marqueePlayers = eligiblePlayers.filter(
    (p) => p.auctionTier === 'MARQUEE'
  );
  const normalizedRequested = initialSetCode?.trim().toUpperCase() ?? null;
  const shouldOpenWithMarquee =
    (normalizedRequested === MARQUEE_SET_CODE && marqueePlayers.length > 0) ||
    (!normalizedRequested &&
      Boolean(options?.enableMarqueeOpeningRound) &&
      marqueePlayers.length > 0);

  if (shouldOpenWithMarquee) {
    const orderedMarquee = [...marqueePlayers].sort(
      compareSequentialPlayerOrder
    );
    const marqueeIds = new Set(orderedMarquee.map((p) => p.id));
    const bySet = new Map<string, PlayerRow[]>();
    for (const player of eligiblePlayers) {
      if (marqueeIds.has(player.id)) continue;
      const code = player.setCode.trim().toUpperCase();
      const list = bySet.get(code) ?? [];
      list.push(player);
      bySet.set(code, list);
    }

    const orderedPlayers: PlayerRow[] = [...orderedMarquee];
    for (const code of MAIN_SET_CODES) {
      const group = bySet.get(code);
      if (group && group.length > 0) {
        orderedPlayers.push(...[...group].sort(compareSequentialPlayerOrder));
      }
    }
    for (const [code, group] of bySet.entries()) {
      if (
        !(MAIN_SET_CODES as readonly string[]).includes(code) &&
        group.length > 0
      ) {
        orderedPlayers.push(...[...group].sort(compareSequentialPlayerOrder));
      }
    }

    return {
      startSetCode: MARQUEE_SET_CODE,
      orderedPlayers,
      randomizedStartPlayerIds: orderedMarquee.map((p) => p.id),
    };
  }

  const bySet = new Map<string, PlayerRow[]>();
  for (const player of eligiblePlayers) {
    const code = player.setCode.trim().toUpperCase();
    const list = bySet.get(code) ?? [];
    list.push(player);
    bySet.set(code, list);
  }

  const requestedSet =
    normalizedRequested && isMainSetCode(normalizedRequested)
      ? normalizedRequested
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
  let sequentialStartPlayerIds: string[] = [];

  for (const code of orderedSetCodes) {
    const group = bySet.get(code) ?? [];
    const sortedGroup = [...group].sort(compareSequentialPlayerOrder);
    if (code === startSetCode) {
      sequentialStartPlayerIds = sortedGroup.map((p) => p.id);
    }
    orderedPlayers.push(...sortedGroup);
  }

  return {
    startSetCode,
    orderedPlayers,
    randomizedStartPlayerIds: sequentialStartPlayerIds,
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
  auctionTier: PlayerAuctionTier;
  playerRating: number;
  reputationScore: number;
  battingImpact: number;
  bowlingImpact: number;
  allRoundValue: number;
  consistencyScore: number;
  roleScarcity: number;
  expectedAuctionValue: number;
  minimumCompetitiveValue: number;
  maximumCompetitiveValue: number;
}

export interface SerializedAuctionFranchiseState {
  id: string;
  auctionSessionId: string;
  franchiseId: string;
  participantId: string;
  managerName: string;
  isOnline: boolean;
  isAi: boolean;
  aiIdentifier: string | null;
  aiDifficulty: AiDifficulty | null;
  participantStatus: string;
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
  gameMode: GameMode;
  aiDifficulty: AiDifficulty | null;
  humanParticipantId: string | null;
  humanFranchiseId: string | null;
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
  stateVersion: number;
  nextAiActionAt: string | null;
  aiPendingFranchiseId: string | null;
  timerExpiresAt: string | null;
  introPhase: PoolIntroPhase;
  introPoolType: PoolIntroType | null;
  introPoolCode: string | null;
  introCountdownEndsAt: string | null;
  createdAt: string;
  startedAt: string;
  serverNow?: string;
  updatedAt: string;
  currentPlayer: SerializedAuctionPlayer | null;
  players: SerializedAuctionPlayer[];
  franchises: SerializedAuctionFranchiseState[];
  recentBids: SerializedAuctionBid[];
  activity: AuctionActivityItem[];
  setOrders: SetOrderProgress[];
  completedSetSummary: CompletedSetSummary | null;
  nextSetSummary: NextSetSummary | null;
  setOUnSoldLog: SetOUnsoldEntry[];
  soloInsight?: SoloAiInsight | null;
}

export interface InitializeAuctionOptions {
  /** Optional starting set code (A-N, P, MQ) chosen by the host when entering a set. */
  initialSetCode?: string;
  /** When true, holds the opening pool in server-authoritative `briefing` state until host starts the 5s countdown. */
  requirePoolIntro?: boolean;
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

  const initialPurseInr = room.virtualPurseInr || croresToInr(room.virtualPurse);
  const isSinglePlayer = room.gameMode === 'single_player';
  const { startSetCode, orderedPlayers, randomizedStartPlayerIds } =
    prepareInitialAuctionPlayers(eligiblePlayers, options?.initialSetCode, {
      enableMarqueeOpeningRound: isSinglePlayer && !options?.initialSetCode,
    });

  const sessionFranchiseIds = roomParticipants
    .map((p) => normalizeFranchiseId(p.selectedFranchise))
    .filter((id): id is string => Boolean(id));
  const aiStrategyState: SessionAiStrategyState | null = isSinglePlayer
    ? generateSessionAiStrategyState({
        sessionSeedKey: `${room.id}:${Date.now()}:${crypto.randomInt(0, 1_000_000)}`,
        franchiseIds: sessionFranchiseIds,
        players: orderedPlayers.map((p) => ({
          playerId: p.id,
          fullName: p.fullName,
          primaryRole: p.primaryRole,
          isOverseas: p.isOverseas,
          basePriceCrores: Number(p.basePrice),
          auctionTier: p.auctionTier,
          playerRating: p.playerRating,
        })),
      })
    : null;
  const humanParticipant = isSinglePlayer
    ? roomParticipants.find((p) => p.id === hostParticipantId && !p.isAi) ??
      roomParticipants.find((p) => !p.isAi)
    : null;
  const humanFranchiseId = humanParticipant?.selectedFranchise
    ? normalizeFranchiseId(humanParticipant.selectedFranchise)
    : null;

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
      gameMode: (room.gameMode as GameMode) ?? 'multiplayer',
      aiDifficulty: (room.aiDifficulty as AiDifficulty | null) ?? null,
      humanParticipantId: humanParticipant?.id ?? null,
      humanFranchiseId,
      aiStrategyState,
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
      isAi: participant.isAi,
      aiIdentifier: participant.aiIdentifier ?? null,
      aiDifficulty: participant.aiDifficulty ?? null,
      participantStatus: participant.participantStatus ?? 'active',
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

  const now = nextActivityTimestamp();
  const requirePoolIntro = Boolean(options?.requirePoolIntro);
  const introPhase: PoolIntroPhase = requirePoolIntro ? 'briefing' : 'none';
  const introPoolType: PoolIntroType | null = requirePoolIntro
    ? isMarqueeSetCode(startSetCode)
      ? 'marquee'
      : 'set'
    : null;
  const introPoolCode: string | null = requirePoolIntro ? startSetCode : null;
  const initialTimerExpiresAt =
    !requirePoolIntro
      ? new Date(now.getTime() + room.auctionTimerDuration * 1000)
      : null;

  const [activeSession] = await tx
    .update(auctionSessions)
    .set({
      status: 'active',
      stateVersion: 1,
      timerExpiresAt: initialTimerExpiresAt,
      introPhase,
      introPoolType,
      introPoolCode,
      introCountdownEndsAt: null,
      updatedAt: now,
    })
    .where(eq(auctionSessions.id, createdSession.id))
    .returning();

  const firstPlayer = orderedPlayers[0];
  if (firstPlayer) {
    await recordActivityInTx(tx, {
      auctionSessionId: createdSession.id,
      eventType: 'LOT_OPEN',
      playerId: firstPlayer.id,
      playerName: firstPlayer.fullName,
      amount: Number(firstPlayer.basePrice),
      message: `Lot #1: ${firstPlayer.fullName} (${firstPlayer.playerCode ?? `Set ${firstPlayer.setCode}`}) opened at base price ${formatCroresShort(Number(firstPlayer.basePrice))}.`,
    });
  }

  if (isSinglePlayer && activeSession && !requirePoolIntro) {
    await syncSinglePlayerAiScheduleInTx(tx, activeSession, {
      playerName: firstPlayer?.fullName,
      playerId: firstPlayer?.id,
      isOverseasPlayer: Boolean(firstPlayer?.isOverseas),
      logConsidering: true,
    });
  }

  return createdSession.id;
}

export async function buildSessionSnapshot(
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

  const [
    playerEntries,
    franchiseEntries,
    recentBidRows,
    setORows,
    setOrderRows,
    activityRows,
  ] = await Promise.all([
    executor
      .select({
        auctionPlayer: auctionPlayers,
        player: players,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(eq(auctionPlayers.auctionSessionId, session.id))
      .orderBy(asc(auctionPlayers.sequenceNumber)),
    executor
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
      .orderBy(asc(participants.joinedAt)),
    executor
      .select()
      .from(auctionBids)
      .where(eq(auctionBids.auctionSessionId, session.id))
      .orderBy(desc(auctionBids.createdAt), desc(auctionBids.sequenceInLot))
      .limit(40),
    executor
      .select()
      .from(unsoldPlayersLog)
      .where(eq(unsoldPlayersLog.auctionSessionId, session.id))
      .orderBy(desc(unsoldPlayersLog.createdAt)),
    executor
      .select()
      .from(auctionSetOrders)
      .where(eq(auctionSetOrders.auctionSessionId, session.id))
      .orderBy(asc(auctionSetOrders.initializedAt)),
    executor
      .select()
      .from(auctionActivityLog)
      .where(eq(auctionActivityLog.auctionSessionId, session.id))
      .orderBy(desc(auctionActivityLog.createdAt))
      .limit(60),
  ]);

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
      auctionTier: player.auctionTier,
      playerRating: player.playerRating,
      reputationScore: player.reputationScore,
      battingImpact: player.battingImpact,
      bowlingImpact: player.bowlingImpact,
      allRoundValue: player.allRoundValue,
      consistencyScore: player.consistencyScore,
      roleScarcity: player.roleScarcity,
      expectedAuctionValue: Number(player.expectedAuctionValue),
      minimumCompetitiveValue: Number(player.minimumCompetitiveValue),
      maximumCompetitiveValue: Number(player.maximumCompetitiveValue),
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
        isAi: state.isAi || participant.isAi,
        aiIdentifier: state.aiIdentifier ?? participant.aiIdentifier ?? null,
        aiDifficulty:
          (state.aiDifficulty as AiDifficulty | null) ??
          (participant.aiDifficulty as AiDifficulty | null) ??
          null,
        participantStatus:
          state.participantStatus ?? participant.participantStatus ?? 'active',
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
    const setPlayers = isMarqueeSetCode(currentSetCode)
      ? serializedPlayers.filter((p) => p.auctionTier === 'MARQUEE')
      : serializedPlayers.filter(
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

  const resolvedGameMode =
    (session.gameMode as GameMode) ??
    (room.gameMode as GameMode) ??
    'multiplayer';
  const resolvedAiDifficulty =
    (session.aiDifficulty as AiDifficulty | null) ??
    (room.aiDifficulty as AiDifficulty | null) ??
    null;

  let soloInsight: SoloAiInsight | null = null;
  if (resolvedGameMode === 'single_player' && currentPlayer) {
    const evalConfig = getAiConfigForDifficulty(
      resolvedAiDifficulty ?? 'medium',
      {
        minSquadSize: session.minSquadSize,
        maxSquadSize: session.maxSquadSize,
      }
    );
    const currentPlayerEval = PlayerEvaluationService.evaluatePlayer(
      {
        playerId: currentPlayer.playerId,
        playerCode: currentPlayer.playerCode,
        fullName: currentPlayer.fullName,
        setCode: currentPlayer.setCode,
        playerTier: currentPlayer.playerTier,
        nationality: currentPlayer.nationality,
        priceTier: currentPlayer.priceTier,
        primaryRole: currentPlayer.primaryRole,
        battingStyle: currentPlayer.battingStyle,
        bowlingStyle: currentPlayer.bowlingStyle,
        isCapped: currentPlayer.isCapped,
        isOverseas: currentPlayer.isOverseas,
        age: currentPlayer.age,
        basePriceCrores: currentPlayer.basePrice,
        basePriceInr: currentPlayer.basePriceInr,
        stats: currentPlayer.stats,
        auctionTier: currentPlayer.auctionTier,
        playerRating: currentPlayer.playerRating,
        reputationScore: currentPlayer.reputationScore,
        battingImpact: currentPlayer.battingImpact,
        bowlingImpact: currentPlayer.bowlingImpact,
        allRoundValue: currentPlayer.allRoundValue,
        consistencyScore: currentPlayer.consistencyScore,
        roleScarcity: currentPlayer.roleScarcity,
        expectedAuctionValue: currentPlayer.expectedAuctionValue,
        minimumCompetitiveValue: currentPlayer.minimumCompetitiveValue,
        maximumCompetitiveValue: currentPlayer.maximumCompetitiveValue,
      },
      evalConfig
    );

    const remainingPool = PlayerScarcityService.summarizeRemainingPool(
      serializedPlayers
        .filter((p) => p.status === 'upcoming' || p.status === 'active')
        .map((p) => ({
          playerId: p.playerId,
          primaryRole: p.primaryRole,
          bowlingStyle: p.bowlingStyle,
          isOverseas: p.isOverseas,
          isCapped: p.isCapped,
        }))
    );

    const scarcity = PlayerScarcityService.assessPlayerScarcity(
      {
        playerId: currentPlayer.playerId,
        playerCode: currentPlayer.playerCode,
        fullName: currentPlayer.fullName,
        setCode: currentPlayer.setCode,
        playerTier: currentPlayer.playerTier,
        nationality: currentPlayer.nationality,
        priceTier: currentPlayer.priceTier,
        primaryRole: currentPlayer.primaryRole,
        battingStyle: currentPlayer.battingStyle,
        bowlingStyle: currentPlayer.bowlingStyle,
        isCapped: currentPlayer.isCapped,
        isOverseas: currentPlayer.isOverseas,
        age: currentPlayer.age,
        basePriceCrores: currentPlayer.basePrice,
        basePriceInr: currentPlayer.basePriceInr,
        stats: currentPlayer.stats,
      },
      remainingPool
    );

    const humanFranchise = session.humanFranchiseId
      ? serializedFranchises.find(
          (f) => f.franchiseId === session.humanFranchiseId
        )
      : undefined;

    let humanSquadNeeds: SoloAiInsight['humanSquadNeeds'];
    if (humanFranchise) {
      const humanPurchases = serializedPlayers.filter(
        (p) =>
          p.status === 'sold' &&
          p.winningFranchiseId === humanFranchise.franchiseId
      );
      const humanSquad = SquadAnalysisService.analyzeSquad(
        {
          franchiseId: humanFranchise.franchiseId,
          shortName: humanFranchise.shortName,
          participantId: humanFranchise.participantId,
          aiIdentifier: 'human',
          difficulty: resolvedAiDifficulty ?? 'medium',
          participantStatus: humanFranchise.participantStatus,
          remainingPurseInr: humanFranchise.remainingPurseInr,
          initialPurseInr: humanFranchise.initialPurseInr,
          playersPurchased: humanFranchise.playersPurchased,
          remainingSquadSlots: humanFranchise.remainingSquadSlots,
          overseasCount: humanPurchases.filter((p) => p.isOverseas).length,
          purchasedPlayers: humanPurchases.map((p) => ({
            playerId: p.playerId,
            primaryRole: p.primaryRole,
            bowlingStyle: p.bowlingStyle,
            isOverseas: p.isOverseas,
            isCapped: p.isCapped,
            priceInr:
              p.finalSellingPriceInr ?? croresToInr(p.finalSellingPrice ?? 0),
          })),
        },
        evalConfig
      );
      const roleNeedScoreForCurrentPlayer =
        humanSquad.roleNeedScores[currentPlayer.primaryRole] ?? 50;
      const expectedRoleFit =
        roleNeedScoreForCurrentPlayer <= 22
          ? 'redundant'
          : currentPlayerEval.overallQualityScore >= 72 &&
            roleNeedScoreForCurrentPlayer >= 78
          ? 'core_starter'
          : roleNeedScoreForCurrentPlayer >= 60
          ? 'key_specialist'
          : 'squad_depth';

      const recommendedFitSummary =
        humanSquad.missingWicketkeeper && currentPlayer.primaryRole === 'Wicketkeeper'
          ? 'Fills your mandatory primary Wicketkeeper vacancy.'
          : currentPlayerEval.bowlingCategory === 'spin' && humanSquad.missingSpinOption
          ? 'Addresses your frontline Spin bowling gap.'
          : currentPlayerEval.bowlingCategory === 'pace' && humanSquad.missingPaceOption
          ? 'Strengthens your frontline Pace attack.'
          : expectedRoleFit === 'redundant'
          ? `Role depth already covered (${humanSquad.countsByRole[currentPlayer.primaryRole]} on roster).`
          : `Adds ${expectedRoleFit.replace('_', ' ')} cover (${roleNeedScoreForCurrentPlayer}/100 fit).`;

      humanSquadNeeds = {
        missingRoles: humanSquad.missingRoles,
        weakRoles: humanSquad.weakRoles,
        insufficientBowlingDepth: humanSquad.insufficientBowlingDepth,
        insufficientBattingDepth: humanSquad.insufficientBattingDepth,
        missingWicketkeeper: humanSquad.missingWicketkeeper,
        missingSpinOption: humanSquad.missingSpinOption,
        missingPaceOption: humanSquad.missingPaceOption,
        roleNeedScoreForCurrentPlayer,
        countsByRole: humanSquad.countsByRole,
        paceBowlers: humanSquad.paceBowlers,
        spinners: humanSquad.spinners,
        overseasPlayers: humanSquad.overseasPlayers,
        indianPlayers: humanSquad.indianPlayers,
        cappedPlayers: humanSquad.cappedPlayers,
        uncappedPlayers: humanSquad.uncappedPlayers,
        expectedRoleFit,
        recommendedFitSummary,
      };
    }

    // Non-sensitive public squad composition & general role needs for AI rivals (no secret limits/bids)
    const aiPublicSquadFits = serializedFranchises
      .filter((f) => f.isAi)
      .map((aiFranchise) => {
        const aiPurchases = serializedPlayers.filter(
          (p) => p.status === 'sold' && p.winningFranchiseId === aiFranchise.franchiseId
        );
        const aiSquad = SquadAnalysisService.analyzeSquad(
          {
            franchiseId: aiFranchise.franchiseId,
            shortName: aiFranchise.shortName,
            participantId: aiFranchise.participantId,
            aiIdentifier: aiFranchise.aiIdentifier ?? `ai-${aiFranchise.franchiseId}`,
            difficulty: resolvedAiDifficulty ?? 'medium',
            participantStatus: aiFranchise.participantStatus,
            remainingPurseInr: aiFranchise.remainingPurseInr,
            initialPurseInr: aiFranchise.initialPurseInr,
            playersPurchased: aiFranchise.playersPurchased,
            remainingSquadSlots: aiFranchise.remainingSquadSlots,
            overseasCount: aiPurchases.filter((p) => p.isOverseas).length,
            purchasedPlayers: aiPurchases.map((p) => ({
              playerId: p.playerId,
              primaryRole: p.primaryRole,
              bowlingStyle: p.bowlingStyle,
              isOverseas: p.isOverseas,
              isCapped: p.isCapped,
              priceInr:
                p.finalSellingPriceInr ?? croresToInr(p.finalSellingPrice ?? 0),
            })),
          },
          evalConfig
        );
        const pubPersonality = getPublicFranchisePersonality(aiFranchise.franchiseId);
        return {
          franchiseId: aiFranchise.franchiseId,
          shortName: aiFranchise.shortName,
          slotsFilled: aiFranchise.playersPurchased,
          remainingSlots: aiFranchise.remainingSquadSlots,
          overseasFilled: aiSquad.overseasPlayers,
          missingRoles: aiSquad.missingRoles,
          missingWicketkeeper: aiSquad.missingWicketkeeper,
          missingSpinOption: aiSquad.missingSpinOption,
          missingPaceOption: aiSquad.missingPaceOption,
          personalityName: pubPersonality.personalityName,
        };
      });

    soloInsight = {
      playerId: currentPlayer.playerId,
      overallQualityScore: currentPlayerEval.overallQualityScore,
      confidenceLevel: currentPlayerEval.confidenceLevel,
      dataCompleteness: currentPlayerEval.dataCompleteness,
      hasVerifiedStats: Boolean(currentPlayer.stats),
      bowlingCategory: currentPlayerEval.bowlingCategory,
      battingScore: currentPlayerEval.battingScore,
      bowlingScore: currentPlayerEval.bowlingScore,
      allRoundScore: currentPlayerEval.allRoundScore,
      wicketkeepingScore: currentPlayerEval.wicketkeepingScore,
      recentFormScore: currentPlayerEval.recentFormScore,
      iplSuitabilityScore: currentPlayerEval.iplSuitabilityScore,
      versatilityScore: currentPlayerEval.versatilityScore,
      riskScore: currentPlayerEval.riskScore,
      strengths: currentPlayerEval.strengths,
      concerns: currentPlayerEval.concerns,
      explanation: currentPlayerEval.explanation,
      scarcity,
      humanSquadNeeds,
      aiPublicSquadFits,
    };
  }

  return {
    id: session.id,
    roomId: room.id,
    roomCode: room.code,
    roomName: room.name,
    gameMode: resolvedGameMode,
    aiDifficulty: resolvedAiDifficulty,
    humanParticipantId: session.humanParticipantId ?? null,
    humanFranchiseId: session.humanFranchiseId ?? null,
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
    stateVersion: session.stateVersion ?? 1,
    nextAiActionAt: session.nextAiActionAt
      ? session.nextAiActionAt.toISOString()
      : null,
    aiPendingFranchiseId: session.aiPendingFranchiseId ?? null,
    timerExpiresAt: session.timerExpiresAt
      ? session.timerExpiresAt.toISOString()
      : null,
    introPhase: session.introPhase ?? 'none',
    introPoolType: session.introPoolType ?? null,
    introPoolCode: session.introPoolCode ?? null,
    introCountdownEndsAt: session.introCountdownEndsAt
      ? session.introCountdownEndsAt.toISOString()
      : null,
    createdAt: session.createdAt.toISOString(),
    startedAt: session.startedAt.toISOString(),
    serverNow: new Date().toISOString(),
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
    activity: activityRows.map((row) => ({
      id: row.id,
      timestamp: row.createdAt.toTimeString().slice(0, 8),
      type: row.eventType as AuctionActivityType,
      playerId: row.playerId ?? undefined,
      playerName: row.playerName ?? undefined,
      franchiseId: row.franchiseId ?? undefined,
      actorName: row.actorName ?? undefined,
      isAi: row.isAi,
      previousAmount:
        row.previousAmount !== null ? Number(row.previousAmount) : null,
      amount: row.amount !== null ? Number(row.amount) : null,
      sequenceInLot: row.sequenceInLot ?? undefined,
      message: row.message,
      metadata: row.metadata ?? null,
    })),
    setOrders,
    completedSetSummary,
    nextSetSummary,
    soloInsight,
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
  return runDbOperation(async (db) => {
    const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      throw new RoomServiceError('ROOM_NOT_FOUND', 'Room not found.', 404);
    }
    return buildSessionSnapshot(db, room);
  }, { operationName: 'get-auction-session-by-room' });
}

export async function getAuctionSessionByRoomCode(
  code: string
): Promise<{
  roomExists: boolean;
  session: PublicAuctionSessionSnapshot | null;
}> {
  const normalizedCode = normalizeRoomCode(code);
  return runDbOperation(async (db) => {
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
  }, { operationName: 'get-auction-session-by-code' });
}

export interface CompactBidDelta {
  roomId: string;
  roomCode: string;
  currentPlayerId: string;
  currentPlayerIndex: number;
  status: 'ACTIVE';
  currentBid: number;
  previousBid: number | null;
  leadingFranchiseId: string;
  leadingParticipantId: string | null;
  bidIncrement: number;
  nextValidBid: number;
  timerDuration: number;
  timerExpiresAt: string | null;
  remainingSeconds: number;
  hammerStage: 0 | 1 | 2 | 3;
  nextAiActionAt: string | null;
  aiPendingFranchiseId: string | null;
  passedFranchiseIds: string[];
  stateVersion: number;
  serverNow: string;
  updatedAt: string;
  activityItem: AuctionActivityItem;
  eventItem?: AuctionEventItem;
  lastEventSequenceNumber?: number;
}

export interface DbCompactBidResult {
  ok: true;
  compact: true;
  delta: CompactBidDelta;
  deduplicated?: boolean;
}

export interface CompactPassDelta {
  serverNow: string;
  updatedAt: string;
  activityItem: AuctionActivityItem;
  eventItem?: AuctionEventItem;
  lastEventSequenceNumber?: number;
}

export interface DbCompactPassResult {
  ok: true;
  compact: true;
  delta: CompactPassDelta;
  deduplicated?: boolean;
}

export interface DbMutationResult {
  ok: true;
  session: PublicAuctionSessionSnapshot;
  deduplicated?: boolean;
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

let lastActivityTsMs = 0;

export function nextActivityTimestamp(): Date {
  const now = Date.now();
  lastActivityTsMs = now > lastActivityTsMs ? now : lastActivityTsMs + 1;
  return new Date(lastActivityTsMs);
}

export async function recordActivityInTx(
  tx: DbExecutor,
  params: {
    auctionSessionId: string;
    eventType: AuctionActivityType;
    playerId?: string | null;
    playerName?: string | null;
    franchiseId?: string | null;
    participantId?: string | null;
    actorName?: string | null;
    isAi?: boolean;
    previousAmount?: number | null;
    amount?: number | null;
    sequenceInLot?: number | null;
    message: string;
    metadata?: AuctionActivityMetadata | null;
  }
): Promise<{ id: string; createdAt: Date }> {
  const createdAt = nextActivityTimestamp();
  const [inserted] = await tx
    .insert(auctionActivityLog)
    .values({
      auctionSessionId: params.auctionSessionId,
      eventType: params.eventType,
      playerId: params.playerId ?? null,
      playerName: params.playerName ?? null,
      franchiseId: params.franchiseId ?? null,
      participantId: params.participantId ?? null,
      actorName: params.actorName ?? null,
      isAi: Boolean(params.isAi),
      previousAmount:
        params.previousAmount !== null && params.previousAmount !== undefined
          ? params.previousAmount.toFixed(2)
          : null,
      amount:
        params.amount !== null && params.amount !== undefined
          ? params.amount.toFixed(2)
          : null,
      sequenceInLot: params.sequenceInLot ?? null,
      message: params.message,
      metadata: params.metadata ?? null,
      createdAt,
    })
    .returning({
      id: auctionActivityLog.id,
      createdAt: auctionActivityLog.createdAt,
    });
  return inserted ?? { id: crypto.randomUUID(), createdAt };
}

export interface RecordEventParams {
  auctionSessionId: string;
  eventType: AuctionEventType;
  playerId?: string | null;
  playerName?: string | null;
  franchiseId?: string | null;
  participantId?: string | null;
  actorName?: string | null;
  isAi?: boolean;
  previousAmount?: number | null;
  amount?: number | null;
  sequenceInLot?: number | null;
  message: string;
  metadata?: AuctionActivityMetadata | null;
}

export async function recordEventInTx(
  tx: DbExecutor,
  sessionId: string,
  currentSeqNumber: number,
  params: RecordEventParams
): Promise<{ id: string; sequenceNumber: number; createdAt: Date }> {
  const createdAt = nextActivityTimestamp();
  const [inserted] = await tx
    .insert(auctionEvents)
    .values({
      auctionSessionId: params.auctionSessionId,
      eventType: params.eventType,
      sequenceNumber: currentSeqNumber,
      playerId: params.playerId ?? null,
      playerName: params.playerName ?? null,
      franchiseId: params.franchiseId ?? null,
      participantId: params.participantId ?? null,
      actorName: params.actorName ?? null,
      isAi: params.isAi ?? false,
      previousAmount:
        params.previousAmount !== null && params.previousAmount !== undefined
          ? params.previousAmount.toFixed(2)
          : null,
      amount:
        params.amount !== null && params.amount !== undefined
          ? params.amount.toFixed(2)
          : null,
      sequenceInLot: params.sequenceInLot ?? null,
      message: params.message,
      metadata: params.metadata ?? null,
      createdAt,
    })
    .returning({
      id: auctionEvents.id,
      sequenceNumber: auctionEvents.sequenceNumber,
      createdAt: auctionEvents.createdAt,
    });

  if (!inserted) {
    throw new Error('Failed to insert auction event');
  }

  return { id: inserted.id, sequenceNumber: currentSeqNumber, createdAt: inserted.createdAt };
}

export async function getOverseasCountByFranchiseInTx(
  tx: DbExecutor,
  sessionId: string
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  const soldOverseas = await tx
    .select({ winningFranchiseId: auctionPlayers.winningFranchiseId })
    .from(auctionPlayers)
    .innerJoin(players, eq(auctionPlayers.playerId, players.id))
    .where(
      and(
        eq(auctionPlayers.auctionSessionId, sessionId),
        eq(auctionPlayers.status, 'sold'),
        eq(players.isOverseas, true)
      )
    );
  for (const row of soldOverseas) {
    if (row.winningFranchiseId) {
      map.set(
        row.winningFranchiseId,
        (map.get(row.winningFranchiseId) ?? 0) + 1
      );
    }
  }
  return map;
}

export async function syncSinglePlayerAiScheduleInTx(
  tx: DbExecutor,
  session: AuctionSessionRow,
  options?: {
    franchiseStates?: AuctionFranchiseStateRow[];
    overseasCountByFranchise?: Map<string, number>;
    isOverseasPlayer?: boolean;
    playerId?: string;
    playerName?: string;
    afterFranchiseId?: string | null;
    overrideDelayMs?: number;
    logConsidering?: boolean;
  }
): Promise<{
  nextAiActionAt: Date | null;
  aiPendingFranchiseId: string | null;
}> {
  if (session.gameMode !== 'single_player') {
    return { nextAiActionAt: null, aiPendingFranchiseId: null };
  }

  if (session.status !== 'active' || (session.introPhase && session.introPhase !== 'none')) {
    await tx
      .update(auctionSessions)
      .set({
        nextAiActionAt: null,
        aiPendingFranchiseId: null,
      })
      .where(eq(auctionSessions.id, session.id));
    return { nextAiActionAt: null, aiPendingFranchiseId: null };
  }

  const allFranchises =
    options?.franchiseStates ??
    (await tx
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.auctionSessionId, session.id)));

  let isOverseasPlayer = options?.isOverseasPlayer;
  let playerId = options?.playerId;
  let playerName = options?.playerName;
  let expectedValueCrores: number | undefined;

  if (
    isOverseasPlayer === undefined ||
    !playerName ||
    session.currentBid !== null
  ) {
    const [activeLot] = await tx
      .select({ player: players })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, session.id),
          eq(auctionPlayers.sequenceNumber, session.currentLotSequence)
        )
      );
    isOverseasPlayer = Boolean(activeLot?.player.isOverseas);
    playerId = playerId ?? activeLot?.player.id;
    playerName = playerName ?? activeLot?.player.fullName;
    if (activeLot?.player.expectedAuctionValue) {
      expectedValueCrores = Number(activeLot.player.expectedAuctionValue);
    }
  }

  const overseasCounts =
    options?.overseasCountByFranchise ??
    (isOverseasPlayer
      ? await getOverseasCountByFranchiseInTx(tx, session.id)
      : new Map<string, number>());

  const nextAi = pickNextEligibleAiFranchise(
    allFranchises.map((f) => ({
      franchiseId: f.franchiseId,
      isAi: f.isAi,
      participantStatus: f.participantStatus,
      remainingSquadSlots: f.remainingSquadSlots,
      overseasCount: overseasCounts.get(f.franchiseId) ?? 0,
    })),
    {
      leadingFranchiseId: session.leadingFranchiseId,
      passedFranchiseIds: session.passedFranchiseIds ?? [],
      afterFranchiseId: options?.afterFranchiseId,
      isOverseasPlayer,
      currentBidCrores:
        session.currentBid !== null ? Number(session.currentBid) : null,
      expectedValueCrores,
      lotSeed: `${session.id}:${session.currentLotSequence}`,
    }
  );

  if (!nextAi) {
    await tx
      .update(auctionSessions)
      .set({
        nextAiActionAt: null,
        aiPendingFranchiseId: null,
      })
      .where(eq(auctionSessions.id, session.id));
    return { nextAiActionAt: null, aiPendingFranchiseId: null };
  }

  const schedule = computeAiResponseSchedule(session.aiDifficulty, {
    timerExpiresAtMs: session.timerExpiresAt?.getTime() ?? null,
    overrideDelayMs: options?.overrideDelayMs,
    franchiseId: nextAi.franchiseId,
  });

  await tx
    .update(auctionSessions)
    .set({
      nextAiActionAt: schedule.scheduledAt,
      aiPendingFranchiseId: nextAi.franchiseId,
    })
    .where(eq(auctionSessions.id, session.id));

  if (
    options?.logConsidering &&
    nextAi.franchiseId !== session.aiPendingFranchiseId
  ) {
    const meta = getFranchiseById(nextAi.franchiseId);
    const shortName = meta?.shortName ?? nextAi.franchiseId.toUpperCase();
    const targetLabel = playerName ?? 'the current player';
    await recordActivityInTx(tx, {
      auctionSessionId: session.id,
      eventType: 'AI_CONSIDERING',
      playerId,
      playerName,
      franchiseId: nextAi.franchiseId,
      actorName: `${shortName} AI`,
      isAi: true,
      message: `${shortName} is considering ${targetLabel}.`,
    });
  }

  return {
    nextAiActionAt: schedule.scheduledAt,
    aiPendingFranchiseId: nextAi.franchiseId,
  };
}

export async function resolveCurrentLotInTx(
  tx: DbExecutor,
  session: AuctionSessionRow
): Promise<DbMutationResult['resolvedOutcome']> {
  if (session.status !== 'active') {
    return undefined;
  }
  if (session.introPhase === 'briefing') {
    return undefined;
  }
  if (
    session.introPhase === 'countdown' &&
    (!session.introCountdownEndsAt ||
      Date.now() < session.introCountdownEndsAt.getTime())
  ) {
    return undefined;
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
      if (winnerState.remainingSquadSlots <= 0) {
        throw new RoomServiceError(
          'SQUAD_FULL',
          'Winning franchise squad is already full.',
          409
        );
      }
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
      .set({
        stateVersion: session.stateVersion + 1,
        nextAiActionAt: null,
        aiPendingFranchiseId: null,
        timerExpiresAt: null,
        updatedAt: new Date(),
      })
      .where(eq(auctionSessions.id, session.id));

    const winnerMeta = getFranchiseById(session.leadingFranchiseId);
    await recordActivityInTx(tx, {
      auctionSessionId: session.id,
      eventType: 'SOLD',
      playerId: player.id,
      playerName: player.fullName,
      franchiseId: session.leadingFranchiseId,
      participantId: session.leadingParticipantId,
      actorName: winnerMeta?.shortName ?? session.leadingFranchiseId,
      isAi: winnerState?.isAi ?? false,
      amount: finalPrice,
      message: `Player sold to ${winnerMeta?.shortName ?? session.leadingFranchiseId} for ${formatCroresShort(finalPrice)}.`,
    });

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
        auctionRemarks: `Marked Unsold at base price ${formatCroresShort(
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
    .set({
      stateVersion: session.stateVersion + 1,
      nextAiActionAt: null,
      aiPendingFranchiseId: null,
      timerExpiresAt: null,
      updatedAt: new Date(),
    })
    .where(eq(auctionSessions.id, session.id));

  await recordActivityInTx(tx, {
    auctionSessionId: session.id,
    eventType: 'UNSOLD',
    playerId: player.id,
    playerName: player.fullName,
    amount: 0,
    message:
      addedToSetO
        ? `${player.fullName} went unsold. Recorded in Set O.`
        : `${player.fullName} went unsold.`,
  });

  return {
    type: 'UNSOLD',
    playerId: player.id,
    playerName: player.fullName,
    price: 0,
    addedToSetO,
  };
}

function haveAllEligibleRivalsPassed(
  allFranchises: readonly AuctionFranchiseStateRow[],
  options: {
    leadingFranchiseId: string | null;
    passedFranchiseIds: readonly string[];
    isOverseasPlayer: boolean;
    overseasCountByFranchise: ReadonlyMap<string, number>;
  }
): boolean {
  const passedSet = new Set(options.passedFranchiseIds);
  const eligibleOthers = allFranchises.filter((f) => {
    if (f.franchiseId === options.leadingFranchiseId) return false;
    if (f.remainingSquadSlots <= 0) return false;
    if (
      options.isOverseasPlayer &&
      (options.overseasCountByFranchise.get(f.franchiseId) ?? 0) >=
        MAX_OVERSEAS_PLAYERS
    ) {
      return false;
    }
    return true;
  });
  return eligibleOthers.every((f) => passedSet.has(f.franchiseId));
}

export async function executeBidInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow,
  participant: ParticipantRow,
  franchiseState: AuctionFranchiseStateRow,
  lotRow: { auctionPlayer: typeof auctionPlayers.$inferSelect; player: PlayerRow },
  options: {
    expectedAmount?: number;
    overrideAiDelayMs?: number;
    activityMetadata?: AuctionActivityMetadata | null;
    allFranchises?: AuctionFranchiseStateRow[];
    compact: true;
  }
): Promise<DbAuctionResult | DbCompactBidResult>;
export async function executeBidInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow,
  participant: ParticipantRow,
  franchiseState: AuctionFranchiseStateRow,
  lotRow: { auctionPlayer: typeof auctionPlayers.$inferSelect; player: PlayerRow },
  options?: {
    expectedAmount?: number;
    overrideAiDelayMs?: number;
    activityMetadata?: AuctionActivityMetadata | null;
    allFranchises?: AuctionFranchiseStateRow[];
    compact?: false;
  }
): Promise<DbAuctionResult>;
export async function executeBidInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow,
  participant: ParticipantRow,
  franchiseState: AuctionFranchiseStateRow,
  lotRow: { auctionPlayer: typeof auctionPlayers.$inferSelect; player: PlayerRow },
  options?: {
    expectedAmount?: number;
    overrideAiDelayMs?: number;
    activityMetadata?: AuctionActivityMetadata | null;
    allFranchises?: AuctionFranchiseStateRow[];
    compact?: boolean;
  }
): Promise<DbAuctionResult | DbCompactBidResult> {
  if (session.introPhase && session.introPhase !== 'none') {
    return {
      ok: false,
      code: 'POOL_INTRO_ACTIVE',
      error:
        session.introPhase === 'briefing'
          ? 'Review the player pool briefing and click Start Auction before bidding.'
          : 'Bidding opens once the 5-second auction countdown finishes.',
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

  if (lotRow.auctionPlayer.status !== 'active') {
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
    if (Number(overseasRow?.count ?? 0) >= MAX_OVERSEAS_PLAYERS) {
      return {
        ok: false,
        code: 'OVERSEAS_LIMIT',
        error: `Overseas limit reached (${MAX_OVERSEAS_PLAYERS}/${MAX_OVERSEAS_PLAYERS}).`,
      };
    }
  }

  const currentBidNum =
    session.currentBid !== null ? Number(session.currentBid) : null;
  const basePriceNum = Number(lotRow.auctionPlayer.basePrice);
  const requiredBid = calculateNextValidBid(currentBidNum, basePriceNum);

  if (
    options?.expectedAmount !== undefined &&
    croresToLakhs(options.expectedAmount) !== croresToLakhs(requiredBid)
  ) {
    return {
      ok: false,
      code: 'STALE_BID',
      error: `Bid updated! Next valid bid is ${formatCroresShort(requiredBid)}.`,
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
      error: `Insufficient purse! Need ${formatCroresShort(
        requiredBid
      )}, remaining ${formatCroresShort(remainingPurseNum)}.`,
    };
  }

  const priorLotBids =
    currentBidNum === null
      ? []
      : await tx
          .select({ franchiseId: auctionBids.franchiseId })
          .from(auctionBids)
          .where(eq(auctionBids.auctionPlayerId, lotRow.auctionPlayer.id));

  const nextSeqInLot = priorLotBids.length + 1;
  const distinctBiddersBefore = new Set(priorLotBids.map((b) => b.franchiseId));
  const isNewEntrant = !distinctBiddersBefore.has(franchiseState.franchiseId);
  distinctBiddersBefore.add(franchiseState.franchiseId);
  const activeCompetitorCount = Array.from(distinctBiddersBefore).filter(
    (fid) => !passed.includes(fid)
  ).length;
  const isBiddingWar = activeCompetitorCount >= 2;
  const now = nextActivityTimestamp();
  const nextTimerExpiresAt =
    room.gameMode === 'single_player'
      ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
      : session.timerExpiresAt;

  let allFranchises: AuctionFranchiseStateRow[] | undefined =
    options?.allFranchises;
  let allRivalsPassed = false;
  let scheduledNextAiActionAt: Date | null = session.nextAiActionAt ?? null;
  let scheduledAiPendingFranchiseId: string | null =
    session.aiPendingFranchiseId ?? null;

  if (room.gameMode === 'single_player') {
    allFranchises =
      allFranchises ??
      (await tx
        .select()
        .from(auctionFranchiseStates)
        .where(eq(auctionFranchiseStates.auctionSessionId, session.id)));
    const overseasCountByFranchise = lotRow.player.isOverseas
      ? await getOverseasCountByFranchiseInTx(tx, session.id)
      : new Map<string, number>();

    allRivalsPassed = haveAllEligibleRivalsPassed(allFranchises, {
      leadingFranchiseId: franchiseState.franchiseId,
      passedFranchiseIds: passed,
      isOverseasPlayer: lotRow.player.isOverseas,
      overseasCountByFranchise,
    });

    if (allRivalsPassed) {
      scheduledNextAiActionAt = null;
      scheduledAiPendingFranchiseId = null;
    } else {
      const nextAi = pickNextEligibleAiFranchise(
        allFranchises.map((f) => ({
          franchiseId: f.franchiseId,
          isAi: f.isAi,
          participantStatus: f.participantStatus,
          remainingSquadSlots: f.remainingSquadSlots,
          overseasCount: overseasCountByFranchise.get(f.franchiseId) ?? 0,
        })),
        {
          leadingFranchiseId: franchiseState.franchiseId,
          passedFranchiseIds: passed,
          afterFranchiseId: franchiseState.franchiseId,
          isOverseasPlayer: lotRow.player.isOverseas,
          currentBidCrores: requiredBid,
          expectedValueCrores: Number(lotRow.player.expectedAuctionValue),
          lotSeed: `${session.id}:${session.currentLotSequence}`,
        }
      );

      if (!nextAi) {
        scheduledNextAiActionAt = null;
        scheduledAiPendingFranchiseId = null;
      } else {
        const schedule = computeAiResponseSchedule(session.aiDifficulty, {
          timerExpiresAtMs: nextTimerExpiresAt?.getTime() ?? null,
          overrideDelayMs: options?.overrideAiDelayMs,
          franchiseId: nextAi.franchiseId,
        });
        scheduledNextAiActionAt = schedule.scheduledAt;
        scheduledAiPendingFranchiseId = nextAi.franchiseId;
      }
    }
  }

  const nextVersion = session.stateVersion + 1;

  const meta = getFranchiseById(franchiseState.franchiseId);
  const shortName = meta?.shortName ?? franchiseState.franchiseId.toUpperCase();
  const prevCrores = currentBidNum ?? 0;
  let milestoneCrores: number | null = null;
  if (prevCrores < 20 && requiredBid >= 20) milestoneCrores = 20;
  else if (prevCrores < 15 && requiredBid >= 15) milestoneCrores = 15;
  else if (prevCrores < 10 && requiredBid >= 10) milestoneCrores = 10;

  let bidMessage: string;
  if (milestoneCrores !== null) {
    bidMessage = `The bidding crosses ₹${milestoneCrores} crore! ${shortName} raises the paddle to ${formatCroresShort(requiredBid)} for ${lotRow.player.fullName}!`;
  } else if (nextSeqInLot === 1) {
    bidMessage = participant.isAi
      ? `${shortName} opens the bidding at ${formatCroresShort(requiredBid)} for ${lotRow.player.fullName}!`
      : `${participant.displayName} (${shortName}) opens the bidding at ${formatCroresShort(requiredBid)} for ${lotRow.player.fullName}!`;
  } else if (isNewEntrant) {
    bidMessage = participant.isAi
      ? `${shortName} enters the bidding at ${formatCroresShort(requiredBid)} for ${lotRow.player.fullName}!`
      : `${participant.displayName} (${shortName}) enters the bidding at ${formatCroresShort(requiredBid)}!`;
  } else if (isBiddingWar && nextSeqInLot % 2 === 0) {
    bidMessage = `${shortName} raises the paddle to ${formatCroresShort(requiredBid)} for ${lotRow.player.fullName}!`;
  } else {
    bidMessage = `${shortName} is still in the race at ${formatCroresShort(requiredBid)}!`;
  }

  const activityMetadata: AuctionActivityMetadata = {
    ...(options?.activityMetadata ?? {}),
    isBiddingWar,
    activeCompetitorCount,
    milestoneCrores,
    commentaryTag: milestoneCrores
      ? `milestone_${milestoneCrores}cr`
      : isNewEntrant
        ? 'new_entrant'
        : isBiddingWar
          ? 'bidding_war'
          : 'bid_raise',
  };

  const nextEventSeq = session.nextEventSequence + 1;
  const [, updatedSessions, insertedActivity, insertedEvent] =
    await Promise.all([
      tx.insert(auctionBids).values({
        auctionSessionId: session.id,
        auctionPlayerId: lotRow.auctionPlayer.id,
        playerId: lotRow.player.id,
        franchiseId: franchiseState.franchiseId,
        participantId: participant.id,
        bidAmount: requiredBid.toFixed(2),
        bidAmountInr: requiredBidInr,
        previousBidAmount: session.currentBid,
        sequenceInLot: nextSeqInLot,
      }),
      tx
        .update(auctionSessions)
        .set({
          previousBid: session.currentBid,
          previousBidInr: session.currentBidInr,
          currentBid: requiredBid.toFixed(2),
          currentBidInr: requiredBidInr,
          leadingFranchiseId: franchiseState.franchiseId,
          leadingParticipantId: participant.id,
          stateVersion: nextVersion,
          timerExpiresAt: nextTimerExpiresAt,
          nextAiActionAt: scheduledNextAiActionAt,
          aiPendingFranchiseId: scheduledAiPendingFranchiseId,
          nextEventSequence: nextEventSeq,
          updatedAt: now,
        })
        .where(eq(auctionSessions.id, session.id))
        .returning(),
      recordActivityInTx(tx, {
        auctionSessionId: session.id,
        eventType: 'BID',
        playerId: lotRow.player.id,
        playerName: lotRow.player.fullName,
        franchiseId: franchiseState.franchiseId,
        participantId: participant.id,
        actorName: participant.displayName,
        isAi: participant.isAi,
        previousAmount: currentBidNum,
        amount: requiredBid,
        sequenceInLot: nextSeqInLot,
        message: bidMessage,
        metadata: activityMetadata,
      }),
      recordEventInTx(tx, session.id, nextEventSeq, {
        auctionSessionId: session.id,
        eventType: 'BID_PLACED',
        playerId: lotRow.player.id,
        playerName: lotRow.player.fullName,
        franchiseId: franchiseState.franchiseId,
        participantId: participant.id,
        actorName: participant.displayName,
        isAi: participant.isAi,
        previousAmount: currentBidNum,
        amount: requiredBid,
        sequenceInLot: nextSeqInLot,
        message: bidMessage,
        metadata: activityMetadata,
      }),
    ]);

  const updatedSession = updatedSessions[0];
  let resolvedOutcome: DbMutationResult['resolvedOutcome'];
  if (room.gameMode === 'single_player' && updatedSession && allRivalsPassed) {
    resolvedOutcome = await resolveCurrentLotInTx(tx, updatedSession);
  }

  if (options?.compact && !resolvedOutcome && updatedSession) {
    const serverNowDate = new Date();
    const timerExpiresAtMs = updatedSession.timerExpiresAt?.getTime() ?? null;
    const remainingSeconds =
      timerExpiresAtMs !== null
        ? Math.max(0, Math.ceil((timerExpiresAtMs - serverNowDate.getTime()) / 1000))
        : updatedSession.auctionTimerDuration;
    const nextValidBid = calculateNextValidBid(requiredBid, basePriceNum);
    const bidIncrement = getNextBidIncrement(requiredBid);

    return {
      ok: true,
      compact: true,
      delta: {
        roomId: room.id,
        roomCode: room.code,
        currentPlayerId: lotRow.player.id,
        currentPlayerIndex: Math.max(0, updatedSession.currentLotSequence - 1),
        status: 'ACTIVE',
        currentBid: requiredBid,
        previousBid: currentBidNum,
        leadingFranchiseId: franchiseState.franchiseId,
        leadingParticipantId: participant.id,
        bidIncrement,
        nextValidBid,
        timerDuration: updatedSession.auctionTimerDuration,
        timerExpiresAt: updatedSession.timerExpiresAt
          ? updatedSession.timerExpiresAt.toISOString()
          : null,
        remainingSeconds,
        hammerStage: 0,
        nextAiActionAt: updatedSession.nextAiActionAt
          ? updatedSession.nextAiActionAt.toISOString()
          : null,
        aiPendingFranchiseId: updatedSession.aiPendingFranchiseId ?? null,
        passedFranchiseIds: updatedSession.passedFranchiseIds ?? [],
        stateVersion: updatedSession.stateVersion,
        serverNow: serverNowDate.toISOString(),
        updatedAt: updatedSession.updatedAt.toISOString(),
        activityItem: {
          id: insertedActivity.id,
          timestamp: insertedActivity.createdAt.toTimeString().slice(0, 8),
          type: 'BID',
          playerId: lotRow.player.id,
          playerName: lotRow.player.fullName,
          franchiseId: franchiseState.franchiseId,
          actorName: participant.displayName,
          isAi: participant.isAi,
          previousAmount: currentBidNum,
          amount: requiredBid,
          sequenceInLot: nextSeqInLot,
          message: bidMessage,
          metadata: activityMetadata,
        },
        eventItem: insertedEvent
          ? {
              id: insertedEvent.id,
              timestamp: insertedEvent.createdAt.toTimeString().slice(0, 8),
              sequenceNumber: insertedEvent.sequenceNumber,
              type: 'BID_PLACED',
              playerId: lotRow.player.id,
              playerName: lotRow.player.fullName,
              franchiseId: franchiseState.franchiseId,
              participantId: participant.id,
              actorName: participant.displayName,
              isAi: participant.isAi,
              previousAmount: currentBidNum,
              amount: requiredBid,
              sequenceInLot: nextSeqInLot,
              message: bidMessage,
              metadata: activityMetadata,
            }
          : undefined,
        lastEventSequenceNumber: nextEventSeq,
      },
    };
  }

  const snapshot = (await buildSessionSnapshot(tx, room))!;
  return { ok: true, session: snapshot, resolvedOutcome };
}

export async function executePassInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow,
  caller: AuctionFranchiseStateRow,
  lotRow: { auctionPlayer: typeof auctionPlayers.$inferSelect; player: PlayerRow },
  allFranchises: AuctionFranchiseStateRow[],
  options: {
    actorName?: string;
    isAi?: boolean;
    overrideAiDelayMs?: number;
    activityMetadata?: AuctionActivityMetadata | null;
    compact: true;
  }
): Promise<DbAuctionResult | DbCompactPassResult>;
export async function executePassInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow,
  caller: AuctionFranchiseStateRow,
  lotRow: { auctionPlayer: typeof auctionPlayers.$inferSelect; player: PlayerRow },
  allFranchises: AuctionFranchiseStateRow[],
  options?: {
    actorName?: string;
    isAi?: boolean;
    overrideAiDelayMs?: number;
    activityMetadata?: AuctionActivityMetadata | null;
    compact?: false;
  }
): Promise<DbAuctionResult>;
export async function executePassInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow,
  caller: AuctionFranchiseStateRow,
  lotRow: { auctionPlayer: typeof auctionPlayers.$inferSelect; player: PlayerRow },
  allFranchises: AuctionFranchiseStateRow[],
  options?: {
    actorName?: string;
    isAi?: boolean;
    overrideAiDelayMs?: number;
    activityMetadata?: AuctionActivityMetadata | null;
    compact?: boolean;
  }
): Promise<DbAuctionResult | DbCompactPassResult> {
  if (session.introPhase && session.introPhase !== 'none') {
    return {
      ok: false,
      code: 'POOL_INTRO_ACTIVE',
      error:
        session.introPhase === 'briefing'
          ? 'Review the player pool briefing and click Start Auction before passing.'
          : 'Bidding opens once the 5-second auction countdown finishes.',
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
  const nextVersion = session.stateVersion + 1;
  const nextEventSeq = (session.nextEventSequence ?? 0) + 1;

  const [updatedSession] = await tx
    .update(auctionSessions)
    .set({
      passedFranchiseIds: nextPassed,
      stateVersion: nextVersion,
      nextEventSequence: nextEventSeq,
      updatedAt: new Date(),
    })
    .where(eq(auctionSessions.id, session.id))
    .returning();

  const meta = getFranchiseById(caller.franchiseId);
  const shortName = meta?.shortName ?? caller.franchiseId.toUpperCase();
  const isAi = options?.isAi ?? caller.isAi;
  const [insertedActivity, insertedEvent] = await Promise.all([
    recordActivityInTx(tx, {
      auctionSessionId: session.id,
      eventType: 'PASS',
      playerId: lotRow.player.id,
      playerName: lotRow.player.fullName,
      franchiseId: caller.franchiseId,
      participantId: caller.participantId,
      actorName: options?.actorName ?? (isAi ? `${shortName} AI` : shortName),
      isAi,
      message: `${shortName} has passed on ${lotRow.player.fullName}.`,
      metadata: options?.activityMetadata ?? null,
    }),
    recordEventInTx(tx, session.id, nextEventSeq, {
      auctionSessionId: session.id,
      eventType: 'PARTICIPANT_PASSED',
      playerId: lotRow.player.id,
      playerName: lotRow.player.fullName,
      franchiseId: caller.franchiseId,
      participantId: caller.participantId,
      actorName: options?.actorName ?? (isAi ? `${shortName} AI` : shortName),
      isAi,
      sequenceInLot: 0,
      message: `${shortName} has passed on ${lotRow.player.fullName}.`,
      metadata: options?.activityMetadata ?? null,
    }),
  ]);

  const overseasCountByFranchise = lotRow.player.isOverseas
    ? await getOverseasCountByFranchiseInTx(tx, session.id)
    : new Map<string, number>();

  let resolvedOutcome: DbMutationResult['resolvedOutcome'];
  if (
    haveAllEligibleRivalsPassed(allFranchises, {
      leadingFranchiseId: session.leadingFranchiseId,
      passedFranchiseIds: nextPassed,
      isOverseasPlayer: lotRow.player.isOverseas,
      overseasCountByFranchise,
    })
  ) {
    resolvedOutcome = await resolveCurrentLotInTx(
      tx,
      updatedSession ?? {
        ...session,
        passedFranchiseIds: nextPassed,
        stateVersion: nextVersion,
      }
    );
  } else if (room.gameMode === 'single_player' && updatedSession) {
    await syncSinglePlayerAiScheduleInTx(tx, updatedSession, {
      franchiseStates: allFranchises,
      overseasCountByFranchise,
      isOverseasPlayer: lotRow.player.isOverseas,
      playerId: lotRow.player.id,
      playerName: lotRow.player.fullName,
      afterFranchiseId: caller.franchiseId,
      overrideDelayMs: options?.overrideAiDelayMs,
      logConsidering: false,
    });
  }

  const snapshot = (await buildSessionSnapshot(tx, room))!;

  if (options?.compact) {
    return {
      ok: true,
      compact: true,
      delta: {
        serverNow: new Date().toISOString(),
        updatedAt: updatedSession?.updatedAt.toISOString() ?? new Date().toISOString(),
        activityItem: {
          id: insertedActivity.id,
          timestamp: insertedActivity.createdAt.toTimeString().slice(0, 8),
          type: 'PASS',
          playerId: lotRow.player.id,
          playerName: lotRow.player.fullName,
          franchiseId: caller.franchiseId,
          actorName: options?.actorName ?? (isAi ? `${shortName} AI` : shortName),
          isAi,
          message: `${shortName} has passed on ${lotRow.player.fullName}.`,
          metadata: options?.activityMetadata ?? null,
        },
        eventItem: insertedEvent
          ? {
              id: insertedEvent.id,
              timestamp: insertedEvent.createdAt.toTimeString().slice(0, 8),
              sequenceNumber: insertedEvent.sequenceNumber,
              type: 'PARTICIPANT_PASSED',
              playerId: lotRow.player.id,
              playerName: lotRow.player.fullName,
              franchiseId: caller.franchiseId,
              participantId: caller.participantId,
              actorName: options?.actorName ?? (isAi ? `${shortName} AI` : shortName),
              isAi,
              sequenceInLot: 0,
              message: `${shortName} has passed on ${lotRow.player.fullName}.`,
              metadata: options?.activityMetadata ?? null,
            }
          : undefined,
        lastEventSequenceNumber: nextEventSeq,
      },
    };
  }

  return { ok: true, session: snapshot, resolvedOutcome };
}

const RECENT_BID_IDEMPOTENCY_TTL_MS = 60_000;
const MAX_RECENT_BID_IDEMPOTENCY_ENTRIES = 500;
const recentBidIdempotencyCache = new Map<
  string,
  {
    lotSeq: number;
    bidAmountLakhs: number;
    expiresAtMs: number;
    compactDelta?: CompactBidDelta;
  }
>();

function pruneBidIdempotencyCache(nowMs: number): void {
  for (const [k, entry] of recentBidIdempotencyCache.entries()) {
    if (entry.expiresAtMs <= nowMs) {
      recentBidIdempotencyCache.delete(k);
    }
  }
  while (recentBidIdempotencyCache.size > MAX_RECENT_BID_IDEMPOTENCY_ENTRIES) {
    const oldestKey = recentBidIdempotencyCache.keys().next().value;
    if (!oldestKey) break;
    recentBidIdempotencyCache.delete(oldestKey);
  }
}

export async function placeBidInSession(
  roomId: string,
  participantId: string,
  expectedAmount?: number,
  options?: { requestId?: string }
): Promise<DbAuctionResult> {
  const requestId = options?.requestId?.trim();
  const idempotencyKey = requestId
    ? `${roomId}:${participantId}:${requestId}`
    : null;

  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Auction room not found.' };
    }

    const [rawSession] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!rawSession) {
      return {
        ok: false,
        code: 'AUCTION_NOT_INITIALIZED',
        error: 'Auction session has not been initialized.',
      };
    }

    let session = rawSession;
    const reconciled = await reconcilePoolIntroInTx(tx, room, session);
    session = reconciled;

    if (idempotencyKey) {
      const nowMs = Date.now();
      pruneBidIdempotencyCache(nowMs);
      const cached = recentBidIdempotencyCache.get(idempotencyKey);
      if (
        cached &&
        cached.expiresAtMs > nowMs &&
        cached.lotSeq === session.currentLotSequence
      ) {
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return { ok: true, session: snapshot, deduplicated: true };
      }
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

    if (
      room.gameMode === 'single_player' &&
      session.timerExpiresAt &&
      Date.now() > session.timerExpiresAt.getTime()
    ) {
      return {
        ok: false,
        code: 'TIMER_EXPIRED',
        error: 'Auction timer has expired for this player.',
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

    if (!lotRow) {
      return {
        ok: false,
        code: 'LOT_NOT_ACTIVE',
        error: 'Bidding is closed for the current player lot.',
      };
    }

    const result = await executeBidInTx(
      tx,
      room,
      session,
      participant,
      franchiseState,
      lotRow,
      { expectedAmount }
    );

    if (result.ok && idempotencyKey) {
      recentBidIdempotencyCache.set(idempotencyKey, {
        lotSeq: session.currentLotSequence,
        bidAmountLakhs: croresToLakhs(result.session.currentBid ?? 0),
        expiresAtMs: Date.now() + RECENT_BID_IDEMPOTENCY_TTL_MS,
      });
    }

    return result;
  }),
    { operationName: 'place-bid' }
  );
}

/**
 * Single-transaction fast-path for single-player human bids (`/api/single-player/[code]/bid`).
 * Combines token authentication, room + session row locking, parallel franchise/lot lookup,
 * and optional compact response serialization to minimize Neon DB round trips.
 */
export async function placeSinglePlayerBidByCode(
  roomCode: string,
  sessionToken: string | null | undefined,
  expectedAmount?: number,
  options?: { requestId?: string; compact?: boolean }
): Promise<DbAuctionResult | DbCompactBidResult> {
  if (!sessionToken) {
    throw new RoomServiceError(
      'UNAUTHORIZED',
      'You must join this room before performing this action.',
      401
    );
  }

  const normalizedCode = normalizeRoomCode(roomCode);
  const requestId = options?.requestId?.trim();

  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
        const [room] = await tx
          .select()
          .from(rooms)
          .where(eq(rooms.code, normalizedCode));

        if (!room) {
          throw new RoomServiceError('ROOM_NOT_FOUND', 'Room not found.', 404);
        }

        if (room.gameMode !== 'single_player') {
          throw new RoomServiceError(
            'NOT_SINGLE_PLAYER_SESSION',
            'This endpoint only supports single-player sessions.',
            400
          );
        }

        const [participantRows, rawSessions] = await Promise.all([
          tx
            .select()
            .from(participants)
            .where(eq(participants.roomId, room.id)),
          tx
            .select()
            .from(auctionSessions)
            .where(eq(auctionSessions.roomId, room.id))
            .for('update'),
        ]);

        const participant = participantRows.find((p) =>
          verifySessionTokenHash(sessionToken, p.sessionTokenHash)
        );
        if (!participant) {
          throw new RoomServiceError(
            'UNAUTHORIZED',
            'Your room session is invalid or you are no longer a participant in this room.',
            401
          );
        }
        if (participant.isAi) {
          throw new RoomServiceError(
            'FORBIDDEN',
            'AI participants cannot perform human session actions.',
            403
          );
        }

        const rawSession = rawSessions[0];
        if (!rawSession) {
          return {
            ok: false,
            code: 'AUCTION_NOT_INITIALIZED',
            error: 'Auction session has not been initialized.',
          };
        }

        const session = await reconcilePoolIntroInTx(tx, room, rawSession);
        const idempotencyKey = requestId
          ? `${room.id}:${participant.id}:${requestId}`
          : null;

        if (idempotencyKey) {
          const nowMs = Date.now();
          pruneBidIdempotencyCache(nowMs);
          const cached = recentBidIdempotencyCache.get(idempotencyKey);
          if (
            cached &&
            cached.expiresAtMs > nowMs &&
            cached.lotSeq === session.currentLotSequence
          ) {
            if (options?.compact && cached.compactDelta) {
              return {
                ok: true,
                compact: true,
                delta: cached.compactDelta,
                deduplicated: true,
              };
            }
            const snapshot = (await buildSessionSnapshot(tx, room))!;
            return { ok: true, session: snapshot, deduplicated: true };
          }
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

        if (
          session.timerExpiresAt &&
          Date.now() > session.timerExpiresAt.getTime()
        ) {
          return {
            ok: false,
            code: 'TIMER_EXPIRED',
            error: 'Auction timer has expired for this player.',
          };
        }

        if (!participant.isOnline) {
          return {
            ok: false,
            code: 'PARTICIPANT_DISCONNECTED',
            error:
              'Disconnected participants cannot place bids. Reconnecting...',
          };
        }

        const [allFranchises, lotRows] = await Promise.all([
          tx
            .select()
            .from(auctionFranchiseStates)
            .where(eq(auctionFranchiseStates.auctionSessionId, session.id))
            .for('update'),
          tx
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
            .for('update'),
        ]);

        const franchiseState = allFranchises.find(
          (f) => f.participantId === participant.id
        );
        if (!franchiseState) {
          return {
            ok: false,
            code: 'NO_FRANCHISE',
            error: 'You must control a franchise to place a bid.',
          };
        }

        const lotRow = lotRows[0];
        if (!lotRow) {
          return {
            ok: false,
            code: 'LOT_NOT_ACTIVE',
            error: 'Bidding is closed for the current player lot.',
          };
        }

        const result = options?.compact
          ? await executeBidInTx(
              tx,
              room,
              session,
              participant,
              franchiseState,
              lotRow,
              { expectedAmount, allFranchises, compact: true }
            )
          : await executeBidInTx(
              tx,
              room,
              session,
              participant,
              franchiseState,
              lotRow,
              { expectedAmount, allFranchises }
            );

        if (result.ok && idempotencyKey) {
          const isCompact = 'compact' in result && result.compact === true;
          const bidCrores = isCompact
            ? (result as DbCompactBidResult).delta.currentBid
            : ((result as DbMutationResult).session.currentBid ?? 0);
          recentBidIdempotencyCache.set(idempotencyKey, {
            lotSeq: session.currentLotSequence,
            bidAmountLakhs: croresToLakhs(bidCrores),
            expiresAtMs: Date.now() + RECENT_BID_IDEMPOTENCY_TTL_MS,
            ...(isCompact
              ? { compactDelta: (result as DbCompactBidResult).delta }
              : {}),
          });
        }

        return result;
      }),
    { operationName: 'place-single-player-bid' }
  );
}

export async function passLotInSession(
  roomId: string,
  participantId: string
): Promise<DbAuctionResult> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
    const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
    }

    const [rawPassSession] = await tx
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId))
      .for('update');

    if (!rawPassSession) {
      return {
        ok: false,
        code: 'LOT_NOT_ACTIVE',
        error: 'You can only pass while bidding is active.',
      };
    }

    const session = await reconcilePoolIntroInTx(tx, room, rawPassSession);
    if (session.status !== 'active') {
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

    const [callerParticipant] = await tx
      .select({ displayName: participants.displayName, isAi: participants.isAi })
      .from(participants)
      .where(eq(participants.id, participantId));

    return executePassInTx(tx, room, session, caller, lotRow, allFranchises, {
      actorName: callerParticipant?.displayName,
      isAi: callerParticipant?.isAi ?? caller.isAi,
    });
  }),
    { operationName: 'pass-lot' }
  );
}

export async function resolveCurrentLotInSession(
  roomId: string
): Promise<DbAuctionResult> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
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
  }),
    { operationName: 'resolve-lot' }
  );
}

/**
 * Ensures a persisted strict sequential ascending player-number order exists for `setCode` in `auction_set_orders`.
 * If already initialized, returns the existing persisted order without re-sorting or resetting position.
 * Otherwise sorts the eligible `upcoming` players in `setCode` by ascending player number (e.g. IPL-A-001, IPL-A-002...),
 * persists the order, and aligns their `sequenceNumber`s within the set's contiguous sequence slots.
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
        isMarqueeSetCode(setCode)
          ? eq(players.auctionTier, 'MARQUEE')
          : eq(players.setCode, setCode)
      )
    )
    .orderBy(asc(auctionPlayers.sequenceNumber));

  if (upcomingInSet.length === 0) {
    return null;
  }

  const slots = upcomingInSet
    .map((r) => r.auctionPlayer.sequenceNumber)
    .sort((a, b) => a - b);
  const sequentialOrder = [...upcomingInSet].sort((a, b) =>
    compareSequentialPlayerOrder(a.player, b.player)
  );

  // Two-phase sequence reassignment avoids transient unique index collisions
  for (let i = 0; i < sequentialOrder.length; i++) {
    await tx
      .update(auctionPlayers)
      .set({
        sequenceNumber: 1_000_000 + slots[i],
        updatedAt: new Date(),
      })
      .where(eq(auctionPlayers.id, sequentialOrder[i].auctionPlayer.id));
  }

  for (let i = 0; i < sequentialOrder.length; i++) {
    await tx
      .update(auctionPlayers)
      .set({
        sequenceNumber: slots[i],
        updatedAt: new Date(),
      })
      .where(eq(auctionPlayers.id, sequentialOrder[i].auctionPlayer.id));
  }

  const [createdOrder] = await tx
    .insert(auctionSetOrders)
    .values({
      auctionSessionId: sessionId,
      setCode,
      randomizedPlayerIds: sequentialOrder.map((r) => r.player.id),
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
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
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
          isMarqueeSetCode(activeSetCode)
            ? eq(players.auctionTier, 'MARQUEE')
            : eq(players.setCode, activeSetCode)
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

      const now = nextActivityTimestamp();
      const nextTimerExpiresAt = new Date(
        now.getTime() + session.auctionTimerDuration * 1000
      );

      const [updatedSession] = await tx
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
          stateVersion: session.stateVersion + 1,
          nextAiActionAt: null,
          aiPendingFranchiseId: null,
          timerExpiresAt: nextTimerExpiresAt,
          updatedAt: now,
        })
        .where(eq(auctionSessions.id, session.id))
        .returning();

      await recordActivityInTx(tx, {
        auctionSessionId: session.id,
        eventType: 'LOT_OPEN',
        playerId: nextInSet.player.id,
        playerName: nextInSet.player.fullName,
        amount: Number(nextInSet.auctionPlayer.basePrice),
        message: `Lot #${nextInSet.auctionPlayer.sequenceNumber}: ${nextInSet.player.fullName} (${nextInSet.player.playerCode ?? `Set ${activeSetCode}`}) opened at base price ${formatCroresShort(Number(nextInSet.auctionPlayer.basePrice))}.`,
      });

      if (room.gameMode === 'single_player' && updatedSession) {
        await syncSinglePlayerAiScheduleInTx(tx, updatedSession, {
          isOverseasPlayer: nextInSet.player.isOverseas,
          playerId: nextInSet.player.id,
          playerName: nextInSet.player.fullName,
          logConsidering: true,
        });
      }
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
            stateVersion: session.stateVersion + 1,
            nextAiActionAt: null,
            aiPendingFranchiseId: null,
            timerExpiresAt: null,
            updatedAt: new Date(),
          })
          .where(eq(auctionSessions.id, session.id));

        await recordActivityInTx(tx, {
          auctionSessionId: session.id,
          eventType: 'AUCTION_COMPLETED',
          message: 'All players in the auction pool have been processed!',
        });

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
            stateVersion: session.stateVersion + 1,
            nextAiActionAt: null,
            aiPendingFranchiseId: null,
            timerExpiresAt: null,
            updatedAt: new Date(),
          })
          .where(eq(auctionSessions.id, session.id));

      await recordActivityInTx(tx, {
        auctionSessionId: session.id,
        eventType: 'SET_COMPLETED',
        message: `Set ${activeSetCode} completed.`,
      });
    }
    }

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  }),
    { operationName: 'advance-next-player' }
  );
}

export async function reauctionLotInSession(
  roomId: string,
  participantId: string,
  options?: { requirePoolIntro?: boolean }
): Promise<DbAuctionResult> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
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

    const now = nextActivityTimestamp();
    const requirePoolIntro = Boolean(options?.requirePoolIntro);
    const introPhase: PoolIntroPhase = requirePoolIntro ? 'briefing' : 'none';
    const introPoolType: PoolIntroType | null = requirePoolIntro ? 'reauction' : null;
    const introPoolCode: string | null = requirePoolIntro ? 'REAUCTION' : null;
    const nextTimerExpiresAt =
      !requirePoolIntro
        ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
        : null;

    const [updatedSession] = await tx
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
        stateVersion: session.stateVersion + 1,
        nextAiActionAt: null,
        aiPendingFranchiseId: null,
        timerExpiresAt: nextTimerExpiresAt,
        introPhase,
        introPoolType,
        introPoolCode,
        introCountdownEndsAt: null,
        updatedAt: now,
      })
      .where(eq(auctionSessions.id, session.id))
      .returning();

    const [reauctionedPlayer] = await tx
      .select()
      .from(players)
      .where(eq(players.id, currentLot.playerId));

    if (reauctionedPlayer) {
      await recordActivityInTx(tx, {
        auctionSessionId: session.id,
        eventType: 'LOT_OPEN',
        playerId: reauctionedPlayer.id,
        playerName: reauctionedPlayer.fullName,
        amount: Number(currentLot.basePrice),
        message: `${reauctionedPlayer.fullName} brought back to the block at ${formatCroresShort(Number(currentLot.basePrice))}.`,
      });
    }

    if (room.gameMode === 'single_player' && updatedSession && !requirePoolIntro) {
      await syncSinglePlayerAiScheduleInTx(tx, updatedSession, {
        isOverseasPlayer: Boolean(reauctionedPlayer?.isOverseas),
        playerId: reauctionedPlayer?.id,
        playerName: reauctionedPlayer?.fullName,
        logConsidering: true,
      });
    }

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  }),
    { operationName: 'reauction-lot' }
  );
}

export async function setPausedInSession(
  roomId: string,
  participantId: string,
  paused: boolean
): Promise<DbAuctionResult> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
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
        .set({
          status: 'paused',
          stateVersion: session.stateVersion + 1,
          nextAiActionAt: null,
          aiPendingFranchiseId: null,
          timerExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(auctionSessions.id, session.id));

      await recordActivityInTx(tx, {
        auctionSessionId: session.id,
        eventType: 'PAUSED',
        message: 'Host paused the auction.',
      });
    } else if (!paused && session.status === 'paused') {
      const now = nextActivityTimestamp();
      const nextTimerExpiresAt = new Date(
        now.getTime() + session.auctionTimerDuration * 1000
      );

      const [resumedSession] = await tx
        .update(auctionSessions)
        .set({
          status: 'active',
          stateVersion: session.stateVersion + 1,
          timerExpiresAt: nextTimerExpiresAt,
          updatedAt: now,
        })
        .where(eq(auctionSessions.id, session.id))
        .returning();

      await recordActivityInTx(tx, {
        auctionSessionId: session.id,
        eventType: 'RESUMED',
        message: 'Host resumed the auction.',
      });

      if (room.gameMode === 'single_player' && resumedSession) {
        const [activeLot] = await tx
          .select({
            playerId: players.id,
            fullName: players.fullName,
            isOverseas: players.isOverseas,
          })
          .from(auctionPlayers)
          .innerJoin(players, eq(auctionPlayers.playerId, players.id))
          .where(
            and(
              eq(auctionPlayers.auctionSessionId, resumedSession.id),
              eq(auctionPlayers.sequenceNumber, resumedSession.currentLotSequence)
            )
          );

        await syncSinglePlayerAiScheduleInTx(tx, resumedSession, {
          isOverseasPlayer: Boolean(activeLot?.isOverseas),
          playerId: activeLot?.playerId,
          playerName: activeLot?.fullName,
          logConsidering: false,
        });
      }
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
  }),
    { operationName: 'set-paused' }
  );
}

/**
 * Host-only action to enter a specific main auction set (A-N, P) during an active session.
 * Rejects completed sets (read-only), Set O, and mid-bid switches when bids are active.
 */
export async function enterSetInSession(
  roomId: string,
  participantId: string,
  rawSetCode: string,
  options?: { requirePoolIntro?: boolean }
): Promise<DbAuctionResult> {
  const setCode = rawSetCode.trim().toUpperCase();
  if (!isAuctionRoundSetCode(setCode)) {
    return {
      ok: false,
      code: 'INVALID_SET_CODE',
      error:
        setCode === 'O'
          ? 'Set O is the dynamic Unsold Players log and cannot be entered as a standard auction set.'
          : `Invalid auction set "${rawSetCode}".`,
    };
  }

  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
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

    const matchesTargetSet = (p: PlayerRow) =>
      isMarqueeSetCode(setCode)
        ? p.auctionTier === 'MARQUEE'
        : p.setCode.toUpperCase() === setCode;

    if (
      currentLot &&
      currentLot.auctionPlayer.status === 'active' &&
      matchesTargetSet(currentLot.player)
    ) {
      const snapshot = (await buildSessionSnapshot(tx, room))!;
      return { ok: true, session: snapshot };
    }

    const setLots = allLots.filter((row) => matchesTargetSet(row.player));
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
          isMarqueeSetCode(setCode)
            ? eq(players.auctionTier, 'MARQUEE')
            : eq(players.setCode, setCode)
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

    const now = nextActivityTimestamp();
    const requirePoolIntro = Boolean(options?.requirePoolIntro);
    const introPhase: PoolIntroPhase = requirePoolIntro ? 'briefing' : 'none';
    const introPoolType: PoolIntroType | null = requirePoolIntro
      ? isMarqueeSetCode(setCode)
        ? 'marquee'
        : 'set'
      : null;
    const introPoolCode: string | null = requirePoolIntro ? setCode : null;
    const nextTimerExpiresAt =
      room.gameMode === 'single_player' && !requirePoolIntro
        ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
        : null;

    const [updatedSession] = await tx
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
        stateVersion: session.stateVersion + 1,
        nextAiActionAt: null,
        aiPendingFranchiseId: null,
        timerExpiresAt: nextTimerExpiresAt,
        introPhase,
        introPoolType,
        introPoolCode,
        introCountdownEndsAt: null,
        updatedAt: now,
      })
      .where(eq(auctionSessions.id, session.id))
      .returning();

    await recordActivityInTx(tx, {
      auctionSessionId: session.id,
      eventType: 'LOT_OPEN',
      playerId: chosenLot.player.id,
      playerName: chosenLot.player.fullName,
      amount: Number(chosenLot.auctionPlayer.basePrice),
      message: `Entered Set ${setCode} — ${chosenLot.player.fullName} opened at ${formatCroresShort(Number(chosenLot.auctionPlayer.basePrice))}.`,
    });

    if (room.gameMode === 'single_player' && updatedSession && !requirePoolIntro) {
      await syncSinglePlayerAiScheduleInTx(tx, updatedSession, {
        isOverseasPlayer: chosenLot.player.isOverseas,
        playerId: chosenLot.player.id,
        playerName: chosenLot.player.fullName,
        logConsidering: true,
      });
    }

    const snapshot = (await buildSessionSnapshot(tx, room))!;
    return { ok: true, session: snapshot };
  }),
    { operationName: 'enter-set' }
  );
}

export const POOL_INTRO_COUNTDOWN_MS = 5000;
const FIRST_LOT_THINK_BUFFER_MS = 1700;

/**
 * Transitions a session out of `countdown` into live `'none'` introPhase,
 * starting the authoritative lot timer and scheduling the first AI turn with a brief think buffer.
 */
export async function completePoolIntroInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow
): Promise<AuctionSessionRow> {
  if (session.introPhase === 'none') {
    return session;
  }

  const now = new Date();
  const nextTimerExpiresAt =
    room.gameMode === 'single_player'
      ? new Date(now.getTime() + session.auctionTimerDuration * 1000)
      : null;

  const [updatedSession] = await tx
    .update(auctionSessions)
    .set({
      introPhase: 'none',
      introPoolType: null,
      introPoolCode: null,
      introCountdownEndsAt: null,
      timerExpiresAt: nextTimerExpiresAt,
      stateVersion: session.stateVersion + 1,
      updatedAt: now,
    })
    .where(eq(auctionSessions.id, session.id))
    .returning();

  const effectiveSession = updatedSession ?? {
    ...session,
    introPhase: 'none' as PoolIntroPhase,
    introPoolType: null,
    introPoolCode: null,
    introCountdownEndsAt: null,
    timerExpiresAt: nextTimerExpiresAt,
  };

  if (room.gameMode === 'single_player') {
    const [activeLot] = await tx
      .select({
        playerId: players.id,
        fullName: players.fullName,
        isOverseas: players.isOverseas,
      })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, effectiveSession.id),
          eq(auctionPlayers.sequenceNumber, effectiveSession.currentLotSequence)
        )
      );

    await syncSinglePlayerAiScheduleInTx(tx, effectiveSession, {
      isOverseasPlayer: Boolean(activeLot?.isOverseas),
      playerId: activeLot?.playerId,
      playerName: activeLot?.fullName,
      overrideDelayMs: FIRST_LOT_THINK_BUFFER_MS,
      logConsidering: true,
    });
  }

  return effectiveSession;
}

/**
 * Automatically completes an expired 5-second server countdown so refreshes/reconnects
 * after countdown completion resume directly into live bidding without restarting.
 */
export async function reconcilePoolIntroInTx(
  tx: DbExecutor,
  room: RoomRow,
  session: AuctionSessionRow
): Promise<AuctionSessionRow> {
  if (
    session.introPhase === 'countdown' &&
    session.introCountdownEndsAt &&
    Date.now() >= session.introCountdownEndsAt.getTime()
  ) {
    return completePoolIntroInTx(tx, room, session);
  }
  return session;
}

/**
 * Starts the server-authoritative 5-second countdown for the active pool briefing.
 * Idempotent if already in `countdown` (double-click protection).
 */
export async function startPoolIntroCountdownInSession(
  roomId: string,
  participantId: string
): Promise<DbAuctionResult> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
        const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
        if (!room) {
          return { ok: false, code: 'ROOM_NOT_FOUND', error: 'Room not found.' };
        }

        if (room.hostParticipantId !== participantId) {
          return {
            ok: false,
            code: 'FORBIDDEN',
            error: 'Only the host can start the auction countdown.',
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

        const reconciled = await reconcilePoolIntroInTx(tx, room, session);

        if (reconciled.introPhase === 'none') {
          const snapshot = (await buildSessionSnapshot(tx, room))!;
          return { ok: true, session: snapshot, deduplicated: true };
        }

        if (reconciled.introPhase === 'countdown') {
          // Double-click protection: return existing countdown without resetting endsAt
          const snapshot = (await buildSessionSnapshot(tx, room))!;
          return { ok: true, session: snapshot, deduplicated: true };
        }

        const now = new Date();
        const countdownEndsAt = new Date(now.getTime() + POOL_INTRO_COUNTDOWN_MS);

        await tx
          .update(auctionSessions)
          .set({
            introPhase: 'countdown',
            introCountdownEndsAt: countdownEndsAt,
            timerExpiresAt: null,
            nextAiActionAt: null,
            aiPendingFranchiseId: null,
            stateVersion: reconciled.stateVersion + 1,
            updatedAt: now,
          })
          .where(eq(auctionSessions.id, reconciled.id));

        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return { ok: true, session: snapshot };
      }),
    { operationName: 'start-pool-intro-countdown' }
  );
}

/**
 * Completes the 5-second countdown once elapsed and transitions into live auction bidding.
 * Idempotent if already completed. Rejects premature completion before countdown expires.
 */
export async function completePoolIntroCountdownInSession(
  roomId: string,
  options?: { forceComplete?: boolean }
): Promise<DbAuctionResult> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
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
            error: 'Auction session has not been initialized.',
          };
        }

        if (session.introPhase === 'none') {
          const snapshot = (await buildSessionSnapshot(tx, room))!;
          return { ok: true, session: snapshot, deduplicated: true };
        }

        if (session.introPhase === 'briefing') {
          return {
            ok: false,
            code: 'COUNTDOWN_NOT_STARTED',
            error: 'Click Start Auction to begin the 5-second countdown first.',
          };
        }

        const nowMs = Date.now();
        if (
          !options?.forceComplete &&
          session.introCountdownEndsAt &&
          nowMs < session.introCountdownEndsAt.getTime() - 250
        ) {
          return {
            ok: false,
            code: 'COUNTDOWN_IN_PROGRESS',
            error: 'Auction countdown is still in progress.',
          };
        }

        await completePoolIntroInTx(tx, room, session);
        const snapshot = (await buildSessionSnapshot(tx, room))!;
        return { ok: true, session: snapshot };
      }),
    { operationName: 'complete-pool-intro-countdown' }
  );
}

export async function reconcilePoolIntroByRoomId(
  roomId: string
): Promise<PublicAuctionSessionSnapshot | null> {
  return runDbOperation(
    (db) =>
      db.transaction(async (tx) => {
        const [room] = await tx.select().from(rooms).where(eq(rooms.id, roomId));
        if (!room) return null;
        const [session] = await tx
          .select()
          .from(auctionSessions)
          .where(eq(auctionSessions.roomId, roomId))
          .for('update');
        if (!session) return null;
        await reconcilePoolIntroInTx(tx, room, session);
        return buildSessionSnapshot(tx, room);
      }),
    { operationName: 'reconcile-pool-intro' }
  );
}
