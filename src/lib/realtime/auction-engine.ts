import { AUCTION_PLAYER_CATALOG } from '@/lib/player-catalog';
import {
  calculateNextValidBid,
  croresToInr,
  croresToLakhs,
  formatCroresShort,
  getNextBidIncrement,
  isAuctionRoundSetCode,
  isMarqueeSetCode,
  lakhsToCrores,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import { getFranchiseById } from '@/lib/franchises';
import {
  mapSessionPlayerToUiPlayer,
  mapSessionToAuctionStateSnapshot,
} from '@/lib/auction-mappers';
import {
  advanceNextPlayerInSession,
  completePoolIntroCountdownInSession,
  enterSetInSession,
  getAuctionSessionByRoomId,
  listActiveMultiplayerSessions,
  passLotInSession,
  placeBidInSession,
  reauctionLotInSession,
  reconcilePoolIntroByRoomId,
  resolveCurrentLotInSession,
  setPausedInSession,
  startPoolIntroCountdownInSession,
  type PublicAuctionSessionSnapshot,
} from '@/lib/services/auction-service';
import {
  getRoomByCode,
  type PublicRoomSnapshot,
} from '@/lib/services/room-service';
import type { Player } from '@/lib/types';
import type {
  AuctionActivityItem,
  AuctionActivityType,
  AuctionFranchiseState,
  AuctionPlayerState,
  AuctionStateSnapshot,
  AuctionTimerPayload,
} from '@/lib/realtime/auction-types';

export { AUCTION_PLAYER_CATALOG };

function formatTimeNow(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function roundCrores(val: number): number {
  return lakhsToCrores(croresToLakhs(val));
}

export interface AuctionActionSuccess {
  ok: true;
  auction: AuctionStateSnapshot;
}

export interface AuctionActionError {
  ok: false;
  code: string;
  error: string;
}

export type AuctionActionResult = AuctionActionSuccess | AuctionActionError;

interface InternalRoomAuction {
  room: PublicRoomSnapshot;
  hasDbSession: boolean;
  state: AuctionStateSnapshot;
  catalog: Player[];
  catalogById: Map<string, Player>;
  interval: ReturnType<typeof setInterval> | null;
  isTicking: boolean;
}

export function createInitialFranchisesFromRoom(
  room: PublicRoomSnapshot
): AuctionFranchiseState[] {
  const list: AuctionFranchiseState[] = [];
  for (const participant of room.participants) {
    if (!participant.selectedFranchise) continue;
    const meta = getFranchiseById(participant.selectedFranchise);
    if (!meta) continue;
    list.push({
      id: meta.id,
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
      initialPurse: room.purse,
      initialPurseInr: room.purseInr || croresToInr(room.purse),
      purse: room.purse,
      purseInr: room.purseInr || croresToInr(room.purse),
      spent: 0,
      spentInr: 0,
      totalSlots: room.maxSquad,
      minSquad: room.minSquad,
      maxOverseas: MAX_OVERSEAS_PLAYERS,
      slotsFilled: 0,
      overseasFilled: 0,
      purchasedPlayers: [],
      participantId: participant.id,
      managerName: participant.displayName,
      isOnline: participant.isOnline,
    });
  }
  return list;
}

export function createInitialAuctionState(
  room: PublicRoomSnapshot
): AuctionStateSnapshot {
  const firstPlayer = AUCTION_PLAYER_CATALOG[0];
  const players: AuctionPlayerState[] = AUCTION_PLAYER_CATALOG.map((p, idx) => ({
    id: p.id,
    status: idx === 0 ? 'IN_AUCTION' : 'UPCOMING',
  }));

  const franchises = createInitialFranchisesFromRoom(room);
  const openingActivity: AuctionActivityItem = {
    id: `evt-open-${Date.now()}`,
    timestamp: formatTimeNow(),
    type: 'LOT_OPEN',
    playerId: firstPlayer.id,
    playerName: firstPlayer.name,
    amount: firstPlayer.basePrice,
    message: `Auction opened for ${firstPlayer.name} at base price ${formatCroresShort(firstPlayer.basePrice)}.`,
  };

  return {
    roomId: room.id,
    roomCode: room.code,
    status: 'ACTIVE',
    currentSetCode: firstPlayer.setCode ?? 'A',
    currentPlayerIndex: 0,
    currentPlayerId: firstPlayer.id,
    currentBid: null,
    previousBid: null,
    leadingFranchiseId: null,
    leadingParticipantId: null,
    bidIncrement: getNextBidIncrement(firstPlayer.basePrice),
    nextValidBid: firstPlayer.basePrice,
    timerDuration: room.timerSeconds,
    remainingSeconds: room.timerSeconds,
    hammerStage: 0,
    passedFranchiseIds: [],
    franchises,
    players,
    setOrders: [],
    completedSetSummary: null,
    nextSetSummary: null,
    setOUnSoldLog: [],
    activity: [openingActivity],
    lastOutcome: null,
    updatedAt: new Date().toISOString(),
  };
}

export class AuctionEngineManager {
  private rooms = new Map<string, InternalRoomAuction>();
  private onTickBroadcast?: (roomId: string, payload: AuctionTimerPayload) => void;
  private onStateBroadcast?: (roomId: string, state: AuctionStateSnapshot) => void;

  constructor(callbacks?: {
    onTickBroadcast?: (roomId: string, payload: AuctionTimerPayload) => void;
    onStateBroadcast?: (roomId: string, state: AuctionStateSnapshot) => void;
  }) {
    this.onTickBroadcast = callbacks?.onTickBroadcast;
    this.onStateBroadcast = callbacks?.onStateBroadcast;
  }

  public getState(roomId: string): AuctionStateSnapshot | null {
    return this.rooms.get(roomId)?.state ?? null;
  }

  private roomLocks = new Map<string, Promise<void>>();

  private withRoomLock<T>(roomId: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.roomLocks.get(roomId) ?? Promise.resolve();
    const run = previous.then(fn, fn);
    const tail = run.then(
      () => undefined,
      () => undefined
    );
    this.roomLocks.set(roomId, tail);
    return run.finally(() => {
      if (this.roomLocks.get(roomId) === tail) {
        this.roomLocks.delete(roomId);
      }
    });
  }

  /**
   * Reloads and reconciles the room's in-memory state with authoritative PostgreSQL state
   * inside the room lock. Returns `{ auction, changed }` so callers can avoid duplicate
   * broadcasts when state already matches the database.
   */
  public async bootstrapActiveRoomsFromDatabase(): Promise<{
    hydratedRoomIds: string[];
    resolvedRoomIds: string[];
  }> {
    const activeSessions = await listActiveMultiplayerSessions();
    const hydratedRoomIds: string[] = [];
    const resolvedRoomIds: string[] = [];
    const nowMs = Date.now();

    for (const row of activeSessions) {
      try {
        if (
          row.introPhase === 'countdown' &&
          row.introCountdownEndsAt &&
          nowMs >= row.introCountdownEndsAt.getTime()
        ) {
          await reconcilePoolIntroByRoomId(row.roomId);
        } else if (
          row.status === 'active' &&
          row.introPhase === 'none' &&
          row.timerExpiresAt &&
          nowMs >= row.timerExpiresAt.getTime()
        ) {
          const resolveRes = await resolveCurrentLotInSession(row.roomId);
          if (resolveRes.ok && resolveRes.resolvedOutcome) {
            resolvedRoomIds.push(row.roomId);
          }
        }

        const synced = await this.syncFromDatabase(row.roomId, {
          forceReload: true,
        });
        if (synced) {
          hydratedRoomIds.push(row.roomId);
        }
      } catch (err) {
        console.error(
          `[auction-bootstrap] Failed to recover room ${row.roomId}:`,
          err
        );
      }
    }

    return { hydratedRoomIds, resolvedRoomIds };
  }

  public async syncFromDatabase(
    roomId: string,
    options?: {
      room?: PublicRoomSnapshot;
      session?: PublicAuctionSessionSnapshot | null;
      forceReload?: boolean;
    }
  ): Promise<{ auction: AuctionStateSnapshot; changed: boolean } | null> {
    return this.withRoomLock(roomId, async () => {
      const session =
        options?.forceReload || !options?.session
          ? await getAuctionSessionByRoomId(roomId)
          : options.session;

      if (!session) {
        return null;
      }

      const existing = this.rooms.get(roomId);
      if (!existing) {
        const room =
          options?.room ?? (await getRoomByCode(session.roomCode)).room;
        const initialized = this.ensureRoomAuction(room, session);
        return { auction: this.cloneState(initialized), changed: true };
      }

      if (options?.room) {
        this.syncRoomMetadata(options.room);
      }

      const currentVersion = existing.state.stateVersion;
      const incomingVersion = session.stateVersion;
      if (
        typeof currentVersion === 'number' &&
        typeof incomingVersion === 'number' &&
        incomingVersion < currentVersion
      ) {
        return { auction: this.cloneState(existing.state), changed: false };
      }

      const mapped = mapSessionToAuctionStateSnapshot(session);
      const isSameVersion =
        typeof currentVersion === 'number' &&
        typeof incomingVersion === 'number' &&
        incomingVersion === currentVersion;
      const sameCoreState =
        isSameVersion &&
        existing.state.status === mapped.status &&
        existing.state.currentSetCode === mapped.currentSetCode &&
        existing.state.currentPlayerId === mapped.currentPlayerId &&
        existing.state.currentBid === mapped.currentBid &&
        existing.state.leadingFranchiseId === mapped.leadingFranchiseId &&
        (existing.state.introPhase ?? 'none') === (mapped.introPhase ?? 'none') &&
        (existing.state.introCountdownEndsAt ?? null) ===
          (mapped.introCountdownEndsAt ?? null) &&
        (existing.state.timerExpiresAt ?? null) ===
          (mapped.timerExpiresAt ?? null) &&
        existing.state.passedFranchiseIds.length ===
          mapped.passedFranchiseIds.length &&
        existing.state.passedFranchiseIds.every(
          (id, idx) => id === mapped.passedFranchiseIds[idx]
        );

      if (sameCoreState) {
        return { auction: this.cloneState(existing.state), changed: false };
      }

      existing.hasDbSession = true;
      this.mergeDbSnapshot(existing, session, {
        resetTimer: true,
        preserveActivity: false,
      });

      if (existing.state.status === 'COMPLETED') {
        this.stopTimerLoop(roomId);
      } else if (!existing.interval) {
        this.startTimerLoop(roomId);
      }

      return { auction: this.cloneState(existing.state), changed: true };
    });
  }

  public ensureRoomAuction(
    room: PublicRoomSnapshot,
    session?: PublicAuctionSessionSnapshot | null
  ): AuctionStateSnapshot {
    const existing = this.rooms.get(room.id);
    if (existing) {
      this.syncRoomMetadata(room);
      return existing.state;
    }

    const catalog =
      session && session.players.length > 0
        ? session.players.map(mapSessionPlayerToUiPlayer)
        : AUCTION_PLAYER_CATALOG;
    const catalogById = new Map<string, Player>(catalog.map((p) => [p.id, p]));
    const state = session
      ? mapSessionToAuctionStateSnapshot(session)
      : createInitialAuctionState(room);

    const entry: InternalRoomAuction = {
      room,
      hasDbSession: Boolean(session),
      state,
      catalog,
      catalogById,
      interval: null,
      isTicking: false,
    };
    this.rooms.set(room.id, entry);
    this.startTimerLoop(room.id);
    return state;
  }

  public syncRoomMetadata(room: PublicRoomSnapshot): AuctionStateSnapshot | null {
    const entry = this.rooms.get(room.id);
    if (!entry) return null;

    entry.room = room;
    const state = entry.state;

    const byParticipantId = new Map(room.participants.map((p) => [p.id, p]));
    const byFranchiseId = new Map(
      room.participants
        .filter((p) => p.selectedFranchise)
        .map((p) => [p.selectedFranchise as string, p])
    );

    for (const franchise of state.franchises) {
      const p =
        (franchise.participantId && byParticipantId.get(franchise.participantId)) ||
        byFranchiseId.get(franchise.id);
      if (p) {
        franchise.participantId = p.id;
        franchise.managerName = p.displayName;
        franchise.isOnline = p.isOnline;
        franchise.participantStatus = p.participantStatus;
      } else {
        franchise.isOnline = false;
      }
    }

    for (const participant of room.participants) {
      if (!participant.selectedFranchise) continue;
      if (state.franchises.some((f) => f.id === participant.selectedFranchise)) {
        continue;
      }
      const meta = getFranchiseById(participant.selectedFranchise);
      if (!meta) continue;
      state.franchises.push({
        id: meta.id,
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
        initialPurse: room.purse,
        initialPurseInr: room.purseInr || croresToInr(room.purse),
        purse: room.purse,
        purseInr: room.purseInr || croresToInr(room.purse),
        spent: 0,
        spentInr: 0,
        totalSlots: room.maxSquad,
        minSquad: room.minSquad,
        maxOverseas: MAX_OVERSEAS_PLAYERS,
        slotsFilled: 0,
        overseasFilled: 0,
        purchasedPlayers: [],
        participantId: participant.id,
        managerName: participant.displayName,
        isOnline: participant.isOnline,
      });
    }

    state.updatedAt = new Date().toISOString();
    return state;
  }

  public syncHostParticipantId(
    roomId: string,
    hostParticipantId: string | null
  ): void {
    const entry = this.rooms.get(roomId);
    if (!entry) return;
    if (entry.room.hostParticipantId === hostParticipantId) return;
    entry.room = {
      ...entry.room,
      hostParticipantId,
      participants: entry.room.participants.map((p) => ({
        ...p,
        isHost: hostParticipantId !== null && p.id === hostParticipantId,
      })),
    };
  }

  public recordParticipantEvent(
    roomId: string,
    type: Extract<
      AuctionActivityType,
      | 'PARTICIPANT_JOINED'
      | 'PARTICIPANT_LEFT'
      | 'PARTICIPANT_RECONNECTED'
      | 'PARTICIPANT_DISCONNECTED'
    >,
    displayName: string,
    franchiseId?: string | null
  ): AuctionStateSnapshot | null {
    const entry = this.rooms.get(roomId);
    if (!entry) return null;

    const meta = franchiseId ? getFranchiseById(franchiseId) : undefined;
    const teamTag = meta ? ` (${meta.shortName})` : '';
    let message = '';
    if (type === 'PARTICIPANT_JOINED') {
      message = `${displayName}${teamTag} joined the auction.`;
    } else if (type === 'PARTICIPANT_LEFT') {
      message = `${displayName}${teamTag} left the room.`;
    } else if (type === 'PARTICIPANT_RECONNECTED') {
      message = `${displayName}${teamTag} reconnected.`;
    } else {
      message = `${displayName}${teamTag} disconnected.`;
    }

    this.pushActivity(entry.state, {
      id: `evt-${type.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: formatTimeNow(),
      type,
      franchiseId: franchiseId ?? undefined,
      actorName: displayName,
      message,
    });
    entry.state.updatedAt = new Date().toISOString();
    return entry.state;
  }

  private mergeDbSnapshot(
    entry: InternalRoomAuction,
    dbSession: PublicAuctionSessionSnapshot,
    options?: {
      resetTimer?: boolean;
      preserveActivity?: boolean;
    }
  ): void {
    if (dbSession.players.length > 0) {
      entry.catalog = dbSession.players.map(mapSessionPlayerToUiPlayer);
      entry.catalogById = new Map(entry.catalog.map((p) => [p.id, p]));
    }
    const mapped = mapSessionToAuctionStateSnapshot(dbSession);
    const prevActivity = entry.state.activity;
    const remainingSeconds = options?.resetTimer
      ? mapped.status === 'SOLD' ||
        mapped.status === 'UNSOLD' ||
        mapped.status === 'SET_COMPLETED' ||
        mapped.status === 'COMPLETED'
        ? 0
        : mapped.remainingSeconds
      : entry.state.remainingSeconds;
    const hammerStage = options?.resetTimer
      ? mapped.status === 'SOLD'
        ? 3
        : 0
      : entry.state.hammerStage;

    entry.state = {
      ...mapped,
      remainingSeconds,
      hammerStage,
      activity: options?.preserveActivity ? prevActivity : mapped.activity,
      updatedAt: new Date().toISOString(),
    };
  }

  public async placeBid(
    roomId: string,
    participantId: string,
    expectedAmount?: number
  ): Promise<AuctionActionResult> {
    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }

      const { state } = entry;
      if (state.status !== 'ACTIVE') {
        return {
          ok: false,
          code: 'LOT_NOT_ACTIVE',
          error:
            state.status === 'PAUSED'
              ? 'Auction is currently paused by the host.'
              : 'Bidding is closed for the current player.',
        };
      }

      if (state.introPhase && state.introPhase !== 'none') {
        return {
          ok: false,
          code: 'POOL_INTRO_ACTIVE',
          error:
            state.introPhase === 'briefing'
              ? 'Review the player pool briefing and click Start Auction before bidding.'
              : 'Bidding opens once the 5-second auction countdown finishes.',
        };
      }

      if (state.remainingSeconds <= 0) {
        return {
          ok: false,
          code: 'TIMER_EXPIRED',
          error: 'Auction timer has expired for this player.',
        };
      }

      const franchise = state.franchises.find(
        (f) => f.participantId === participantId
      );
      if (!franchise) {
        return {
          ok: false,
          code: 'NO_FRANCHISE',
          error: 'You must control a franchise to place a bid.',
        };
      }

      if (franchise.participantStatus === 'left') {
        return {
          ok: false,
          code: 'PARTICIPANT_LEFT',
          error: 'You have left this auction room and cannot place bids.',
        };
      }

      if (!franchise.isOnline) {
        return {
          ok: false,
          code: 'PARTICIPANT_DISCONNECTED',
          error: 'Disconnected participants cannot place bids.',
        };
      }

      if (state.passedFranchiseIds.includes(franchise.id)) {
        return {
          ok: false,
          code: 'ALREADY_PASSED',
          error: 'You passed on this player and cannot re-enter this lot.',
        };
      }

      if (state.leadingFranchiseId === franchise.id) {
        return {
          ok: false,
          code: 'ALREADY_LEADING',
          error: 'Your franchise already holds the highest bid.',
        };
      }

      const player = entry.catalogById.get(state.currentPlayerId);
      if (!player) {
        return {
          ok: false,
          code: 'PLAYER_NOT_FOUND',
          error: 'Active player not found.',
        };
      }

      const requiredBid = calculateNextValidBid(state.currentBid, player.basePrice);

      if (
        expectedAmount !== undefined &&
        croresToLakhs(expectedAmount) !== croresToLakhs(requiredBid)
      ) {
        return {
          ok: false,
          code: 'STALE_BID',
          error: `Bid updated! Next valid bid is ${formatCroresShort(requiredBid)}.`,
        };
      }

      if (entry.hasDbSession) {
        const dbRes = await placeBidInSession(roomId, participantId, expectedAmount);
        if (!dbRes.ok) {
          return dbRes;
        }
        const prevBid = state.currentBid;
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: true,
          preserveActivity: true,
        });
        const latestBidRecord = dbRes.session.recentBids[0];
        const bidderName =
          latestBidRecord?.bidderUsername ??
          franchise.managerName ??
          franchise.shortName;
        this.pushActivity(entry.state, {
          id: `evt-bid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: formatTimeNow(),
          type: 'BID',
          playerId: player.id,
          playerName: player.name,
          franchiseId: franchise.id,
          actorName: bidderName,
          previousAmount: prevBid,
          amount: requiredBid,
          sequenceInLot: latestBidRecord?.sequenceInLot,
          message:
            prevBid === null
              ? `${bidderName} (${franchise.shortName}) opened bidding at ${formatCroresShort(requiredBid)}`
              : `${bidderName} (${franchise.shortName}) bid ${formatCroresShort(requiredBid)} (from ${formatCroresShort(prevBid)})`,
        });
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      // Pure in-memory fallback (used only when no DB session exists)
      if (franchise.slotsFilled >= franchise.totalSlots) {
        return {
          ok: false,
          code: 'SQUAD_FULL',
          error: `Your squad is full (${franchise.totalSlots}/${franchise.totalSlots}).`,
        };
      }

      if (player.isOverseas && franchise.overseasFilled >= franchise.maxOverseas) {
        return {
          ok: false,
          code: 'OVERSEAS_LIMIT',
          error: `Overseas limit reached (${franchise.maxOverseas}/${franchise.maxOverseas}).`,
        };
      }

      if (croresToLakhs(franchise.purse) < croresToLakhs(requiredBid)) {
        return {
          ok: false,
          code: 'INSUFFICIENT_PURSE',
          error: `Insufficient purse! Need ${formatCroresShort(requiredBid)}, remaining ${formatCroresShort(franchise.purse)}.`,
        };
      }

      const prevBid = state.currentBid;
      state.previousBid = prevBid;
      state.currentBid = requiredBid;
      state.leadingFranchiseId = franchise.id;
      state.leadingParticipantId = participantId;
      state.bidIncrement = getNextBidIncrement(requiredBid);
      state.nextValidBid = calculateNextValidBid(requiredBid, player.basePrice);
      state.remainingSeconds = state.timerDuration;
      state.hammerStage = 0;

      this.pushActivity(state, {
        id: `evt-bid-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatTimeNow(),
        type: 'BID',
        playerId: player.id,
        playerName: player.name,
        franchiseId: franchise.id,
        actorName: franchise.managerName ?? franchise.shortName,
        previousAmount: prevBid,
        amount: requiredBid,
        message:
          prevBid === null
            ? `${franchise.shortName} opened bidding at ${formatCroresShort(requiredBid)}`
            : `${franchise.shortName} bid ${formatCroresShort(requiredBid)} (from ${formatCroresShort(prevBid)})`,
      });

      state.updatedAt = new Date().toISOString();
      this.onStateBroadcast?.(roomId, state);
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async passLot(
    roomId: string,
    participantId: string
  ): Promise<AuctionActionResult> {
    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }

      const { state } = entry;
      if (state.status !== 'ACTIVE') {
        return {
          ok: false,
          code: 'LOT_NOT_ACTIVE',
          error: 'You can only pass while bidding is active.',
        };
      }

      const franchise = state.franchises.find(
        (f) => f.participantId === participantId
      );
      if (!franchise) {
        return {
          ok: false,
          code: 'NO_FRANCHISE',
          error: 'You must control a franchise to pass.',
        };
      }

      if (franchise.participantStatus === 'left') {
        return {
          ok: false,
          code: 'PARTICIPANT_LEFT',
          error: 'You have left this auction room and cannot pass.',
        };
      }

      const player = entry.catalogById.get(state.currentPlayerId);

      if (entry.hasDbSession) {
        const dbRes = await passLotInSession(roomId, participantId);
        if (!dbRes.ok) {
          return dbRes;
        }
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: Boolean(dbRes.resolvedOutcome),
          preserveActivity: true,
        });
        this.pushActivity(entry.state, {
          id: `evt-pass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: formatTimeNow(),
          type: 'PASS',
          playerId: player?.id,
          playerName: player?.name,
          franchiseId: franchise.id,
          actorName: franchise.managerName ?? franchise.shortName,
          message: `${franchise.shortName} passed on ${player?.name ?? 'current player'}.`,
        });

        if (dbRes.resolvedOutcome) {
          this.pushOutcomeActivity(entry.state, dbRes.resolvedOutcome, player);
        }
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      if (state.leadingFranchiseId === franchise.id) {
        return {
          ok: false,
          code: 'CANNOT_PASS_LEADING',
          error: 'You cannot pass while holding the leading bid.',
        };
      }

      if (state.passedFranchiseIds.includes(franchise.id)) {
        return {
          ok: false,
          code: 'ALREADY_PASSED',
          error: 'You have already passed on this player.',
        };
      }

      state.passedFranchiseIds.push(franchise.id);
      this.pushActivity(state, {
        id: `evt-pass-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatTimeNow(),
        type: 'PASS',
        playerId: player?.id,
        playerName: player?.name,
        franchiseId: franchise.id,
        actorName: franchise.managerName ?? franchise.shortName,
        message: `${franchise.shortName} passed on ${player?.name ?? 'current player'}.`,
      });

      if (player && state.franchises.length > 0) {
        const eligibleOthers = state.franchises.filter((f) => {
          if (f.id === state.leadingFranchiseId) return false;
          if (f.slotsFilled >= f.totalSlots) return false;
          if (player.isOverseas && f.overseasFilled >= f.maxOverseas) return false;
          return true;
        });
        if (eligibleOthers.every((f) => state.passedFranchiseIds.includes(f.id))) {
          this.resolveCurrentLotInMemory(entry);
        }
      }

      state.updatedAt = new Date().toISOString();
      this.onStateBroadcast?.(roomId, state);
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async nextPlayer(
    roomId: string,
    participantId: string
  ): Promise<AuctionActionResult> {
    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }

      const { room } = entry;
      if (room.hostParticipantId !== participantId) {
        return {
          ok: false,
          code: 'FORBIDDEN',
          error: 'Only the room host can advance to the next player.',
        };
      }

      if (
        !entry.hasDbSession &&
        (entry.state.status === 'ACTIVE' || entry.state.status === 'PAUSED')
      ) {
        return {
          ok: false,
          code: 'LOT_STILL_OPEN',
          error: 'Finish the current player lot before moving to the next player.',
        };
      }

      if (entry.hasDbSession) {
        const previousStatus = entry.state.status;
        const dbRes = await advanceNextPlayerInSession(roomId, participantId);
        if (!dbRes.ok) {
          return dbRes;
        }
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: true,
          preserveActivity: true,
        });
        if (entry.state.status === 'COMPLETED') {
          this.stopTimerLoop(roomId);
          if (previousStatus !== 'COMPLETED') {
            this.pushActivity(entry.state, {
              id: `evt-done-${Date.now()}`,
              timestamp: formatTimeNow(),
              type: 'AUCTION_COMPLETED',
              message: 'All players in the auction pool have been processed!',
            });
            this.onStateBroadcast?.(roomId, entry.state);
          }
          return { ok: true, auction: this.cloneState(entry.state) };
        }
        if (entry.state.status === 'SET_COMPLETED') {
          if (previousStatus !== 'SET_COMPLETED') {
            const summary = entry.state.completedSetSummary;
            this.pushActivity(entry.state, {
              id: `evt-set-done-${Date.now()}`,
              timestamp: formatTimeNow(),
              type: 'SET_COMPLETED',
              message: summary
                ? `${summary.setName} completed (${summary.soldPlayers} Sold, ${summary.unsoldPlayers} Unsold). Waiting for host to start the next set.`
                : `Set ${entry.state.currentSetCode ?? ''} completed! Waiting for host to start the next set.`,
            });
            this.onStateBroadcast?.(roomId, entry.state);
          }
          return { ok: true, auction: this.cloneState(entry.state) };
        }
        const nextP = entry.catalogById.get(entry.state.currentPlayerId);
        if (nextP) {
          this.pushActivity(entry.state, {
            id: `evt-open-${Date.now()}`,
            timestamp: formatTimeNow(),
            type: 'LOT_OPEN',
            playerId: nextP.id,
            playerName: nextP.name,
            amount: nextP.basePrice,
            message: `Auction opened for ${nextP.name} (${nextP.playerCode ?? `Set ${nextP.setCode}`}) at base price ${formatCroresShort(nextP.basePrice)}.`,
          });
        }
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      const state = entry.state;
      const nextIdx = state.players.findIndex((p) => p.status === 'UPCOMING');
      if (nextIdx === -1) {
        state.status = 'COMPLETED';
        this.stopTimerLoop(roomId);
        this.pushActivity(state, {
          id: `evt-done-${Date.now()}`,
          timestamp: formatTimeNow(),
          type: 'AUCTION_COMPLETED',
          message: 'All players in the auction pool have been processed!',
        });
        state.updatedAt = new Date().toISOString();
        this.onStateBroadcast?.(roomId, state);
        return { ok: true, auction: this.cloneState(state) };
      }

      const nextPlayerState = state.players[nextIdx];
      const nextCatalogPlayer = entry.catalogById.get(nextPlayerState.id)!;

      nextPlayerState.status = 'IN_AUCTION';
      state.status = 'ACTIVE';
      state.currentPlayerIndex = nextIdx;
      state.currentPlayerId = nextCatalogPlayer.id;
      state.currentBid = null;
      state.previousBid = null;
      state.leadingFranchiseId = null;
      state.leadingParticipantId = null;
      state.bidIncrement = getNextBidIncrement(nextCatalogPlayer.basePrice);
      state.nextValidBid = nextCatalogPlayer.basePrice;
      state.remainingSeconds = state.timerDuration;
      state.hammerStage = 0;
      state.passedFranchiseIds = [];
      state.lastOutcome = null;

      this.pushActivity(state, {
        id: `evt-open-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'LOT_OPEN',
        playerId: nextCatalogPlayer.id,
        playerName: nextCatalogPlayer.name,
        amount: nextCatalogPlayer.basePrice,
        message: `Auction opened for ${nextCatalogPlayer.name} at base price ${formatCroresShort(nextCatalogPlayer.basePrice)}.`,
      });

      state.updatedAt = new Date().toISOString();
      this.onStateBroadcast?.(roomId, state);
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async enterSet(
    roomId: string,
    participantId: string,
    rawSetCode: string,
    options?: { requirePoolIntro?: boolean }
  ): Promise<AuctionActionResult> {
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

    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }

      const { room, state } = entry;
      if (room.hostParticipantId !== participantId) {
        return {
          ok: false,
          code: 'FORBIDDEN',
          error: 'Only the room host can enter an auction set.',
        };
      }

      if (entry.hasDbSession) {
        const dbRes = await enterSetInSession(roomId, participantId, setCode, {
          requirePoolIntro: options?.requirePoolIntro,
        });
        if (!dbRes.ok) {
          return dbRes;
        }
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: true,
          preserveActivity: true,
        });
        const nextP = entry.catalogById.get(entry.state.currentPlayerId);
        if (nextP) {
          this.pushActivity(entry.state, {
            id: `evt-set-${Date.now()}`,
            timestamp: formatTimeNow(),
            type: 'LOT_OPEN',
            playerId: nextP.id,
            playerName: nextP.name,
            amount: nextP.basePrice,
            message: `Entered Set ${setCode} — Auction opened for ${nextP.name} (${nextP.playerCode ?? `Set ${setCode}`}) at ${formatCroresShort(nextP.basePrice)}.`,
          });
        }
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      if (state.status === 'COMPLETED') {
        return {
          ok: false,
          code: 'AUCTION_COMPLETED',
          error: 'This auction is already completed and results are read-only.',
        };
      }

      const currentPlayer = entry.catalogById.get(state.currentPlayerId);
      if (
        state.status === 'ACTIVE' &&
        currentPlayer?.setCode?.toUpperCase() === setCode
      ) {
        return { ok: true, auction: this.cloneState(state) };
      }

      const nextIdx = state.players.findIndex((ps) => {
        const p = entry.catalogById.get(ps.id);
        return p?.setCode?.toUpperCase() === setCode && ps.status === 'UPCOMING';
      });
      if (nextIdx === -1) {
        return {
          ok: false,
          code: 'SET_COMPLETED',
          error: `Set ${setCode} is already completed. Results are read-only.`,
        };
      }

      if (state.status === 'ACTIVE' && state.currentBid !== null) {
        return {
          ok: false,
          code: 'BIDDING_IN_PROGRESS',
          error:
            'Complete or resolve the current active bidding lot before switching to another set.',
        };
      }

      if (
        state.status === 'ACTIVE' &&
        state.players[state.currentPlayerIndex]?.status === 'IN_AUCTION'
      ) {
        state.players[state.currentPlayerIndex].status = 'UPCOMING';
      }

      const nextPlayerState = state.players[nextIdx];
      const nextCatalogPlayer = entry.catalogById.get(nextPlayerState.id)!;

      nextPlayerState.status = 'IN_AUCTION';
      state.status = 'ACTIVE';
      state.currentPlayerIndex = nextIdx;
      state.currentPlayerId = nextCatalogPlayer.id;
      state.currentBid = null;
      state.previousBid = null;
      state.leadingFranchiseId = null;
      state.leadingParticipantId = null;
      state.bidIncrement = getNextBidIncrement(nextCatalogPlayer.basePrice);
      state.nextValidBid = nextCatalogPlayer.basePrice;
      state.remainingSeconds = state.timerDuration;
      state.hammerStage = 0;
      state.passedFranchiseIds = [];
      state.lastOutcome = null;
      if (options?.requirePoolIntro) {
        state.introPhase = 'briefing';
        state.introPoolType = isMarqueeSetCode(setCode) ? 'marquee' : 'set';
        state.introPoolCode = setCode;
        state.introCountdownEndsAt = null;
      } else {
        state.introPhase = 'none';
        state.introPoolType = null;
        state.introPoolCode = null;
        state.introCountdownEndsAt = null;
      }

      this.pushActivity(state, {
        id: `evt-set-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'LOT_OPEN',
        playerId: nextCatalogPlayer.id,
        playerName: nextCatalogPlayer.name,
        amount: nextCatalogPlayer.basePrice,
        message: `Entered Set ${setCode} — Auction opened for ${nextCatalogPlayer.name} at ${formatCroresShort(nextCatalogPlayer.basePrice)}.`,
      });

      state.updatedAt = new Date().toISOString();
      this.onStateBroadcast?.(roomId, state);
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async reauctionLot(
    roomId: string,
    participantId: string,
    options?: { requirePoolIntro?: boolean }
  ): Promise<AuctionActionResult> {
    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }

      const { room, state } = entry;
      if (room.hostParticipantId !== participantId) {
        return {
          ok: false,
          code: 'FORBIDDEN',
          error: 'Only the room host can re-auction an unsold player.',
        };
      }

      if (state.status === 'COMPLETED') {
        return {
          ok: false,
          code: 'AUCTION_COMPLETED',
          error: 'This auction is already completed and results are read-only.',
        };
      }

      if (state.status !== 'UNSOLD') {
        return {
          ok: false,
          code: 'INVALID_STATE',
          error: 'Only an unsold player can be re-auctioned.',
        };
      }

      const catalogPlayer = entry.catalogById.get(state.currentPlayerId)!;

      if (entry.hasDbSession) {
        const dbRes = await reauctionLotInSession(roomId, participantId, {
          requirePoolIntro: options?.requirePoolIntro,
        });
        if (!dbRes.ok) {
          return dbRes;
        }
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: true,
          preserveActivity: true,
        });
        this.pushActivity(entry.state, {
          id: `evt-reauction-${Date.now()}`,
          timestamp: formatTimeNow(),
          type: 'LOT_OPEN',
          playerId: catalogPlayer.id,
          playerName: catalogPlayer.name,
          amount: catalogPlayer.basePrice,
          message: `${catalogPlayer.name} brought back to the block at ${formatCroresShort(catalogPlayer.basePrice)}.`,
        });
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      const playerState = state.players[state.currentPlayerIndex];
      playerState.status = 'IN_AUCTION';
      state.status = 'ACTIVE';
      state.currentBid = null;
      state.previousBid = null;
      state.leadingFranchiseId = null;
      state.leadingParticipantId = null;
      state.bidIncrement = getNextBidIncrement(catalogPlayer.basePrice);
      state.nextValidBid = catalogPlayer.basePrice;
      state.remainingSeconds = state.timerDuration;
      state.hammerStage = 0;
      state.passedFranchiseIds = [];
      state.lastOutcome = null;
      if (options?.requirePoolIntro) {
        state.introPhase = 'briefing';
        state.introPoolType = 'reauction';
        state.introPoolCode = 'REAUCTION';
        state.introCountdownEndsAt = null;
      } else {
        state.introPhase = 'none';
        state.introPoolType = null;
        state.introPoolCode = null;
        state.introCountdownEndsAt = null;
      }
      state.setOUnSoldLog = state.setOUnSoldLog.filter(
        (item) => item.playerId !== catalogPlayer.id
      );

      this.pushActivity(state, {
        id: `evt-reauction-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'LOT_OPEN',
        playerId: catalogPlayer.id,
        playerName: catalogPlayer.name,
        amount: catalogPlayer.basePrice,
        message: `${catalogPlayer.name} brought back to the block at ${formatCroresShort(catalogPlayer.basePrice)}.`,
      });

      state.updatedAt = new Date().toISOString();
      this.onStateBroadcast?.(roomId, state);
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async setPaused(
    roomId: string,
    participantId: string,
    paused: boolean
  ): Promise<AuctionActionResult> {
    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }

      const { room, state } = entry;
      if (room.hostParticipantId !== participantId) {
        return {
          ok: false,
          code: 'FORBIDDEN',
          error: 'Only the room host can pause or resume the auction.',
        };
      }

      if (entry.hasDbSession) {
        const dbRes = await setPausedInSession(roomId, participantId, paused);
        if (!dbRes.ok) {
          return dbRes;
        }
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: !paused,
          preserveActivity: true,
        });
        this.pushActivity(entry.state, {
          id: `evt-${paused ? 'pause' : 'resume'}-${Date.now()}`,
          timestamp: formatTimeNow(),
          type: paused ? 'PAUSED' : 'RESUMED',
          message: paused
            ? 'Host paused the auction timer.'
            : 'Host resumed the auction.',
        });
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      if (paused && state.status === 'ACTIVE') {
        state.status = 'PAUSED';
        this.pushActivity(state, {
          id: `evt-pause-${Date.now()}`,
          timestamp: formatTimeNow(),
          type: 'PAUSED',
          message: 'Host paused the auction timer.',
        });
      } else if (!paused && state.status === 'PAUSED') {
        state.status = 'ACTIVE';
        this.pushActivity(state, {
          id: `evt-resume-${Date.now()}`,
          timestamp: formatTimeNow(),
          type: 'RESUMED',
          message: 'Host resumed the auction.',
        });
      } else {
        return {
          ok: false,
          code: 'INVALID_STATE',
          error: paused
            ? 'Auction can only be paused while bidding is active.'
            : 'Auction is not paused.',
        };
      }

      state.updatedAt = new Date().toISOString();
      this.onStateBroadcast?.(roomId, state);
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async startPoolIntro(
    roomId: string,
    participantId: string
  ): Promise<AuctionActionResult> {
    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }
      const { room, state } = entry;
      if (room.hostParticipantId !== participantId) {
        return {
          ok: false,
          code: 'FORBIDDEN',
          error: 'Only the room host can start the auction countdown.',
        };
      }

      if (entry.hasDbSession) {
        const dbRes = await startPoolIntroCountdownInSession(
          roomId,
          participantId
        );
        if (!dbRes.ok) return dbRes;
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: true,
          preserveActivity: true,
        });
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      if (state.introPhase === 'briefing') {
        state.introPhase = 'countdown';
        state.introCountdownEndsAt = new Date(Date.now() + 5000).toISOString();
        state.updatedAt = new Date().toISOString();
        this.onStateBroadcast?.(roomId, state);
      }
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async completePoolIntro(roomId: string): Promise<AuctionActionResult> {
    return this.withRoomLock(roomId, async () => {
      const entry = this.rooms.get(roomId);
      if (!entry) {
        return {
          ok: false,
          code: 'AUCTION_NOT_INITIALIZED',
          error: 'Auction state is not initialized for this room.',
        };
      }

      if (entry.hasDbSession) {
        const dbRes = await completePoolIntroCountdownInSession(roomId);
        if (!dbRes.ok) return dbRes;
        this.mergeDbSnapshot(entry, dbRes.session, {
          resetTimer: true,
          preserveActivity: true,
        });
        this.onStateBroadcast?.(roomId, entry.state);
        return { ok: true, auction: this.cloneState(entry.state) };
      }

      const { state } = entry;
      if (state.introPhase === 'countdown') {
        state.introPhase = 'none';
        state.introPoolType = null;
        state.introPoolCode = null;
        state.introCountdownEndsAt = null;
        state.remainingSeconds = state.timerDuration;
        state.hammerStage = 0;
        state.updatedAt = new Date().toISOString();
        this.onStateBroadcast?.(roomId, state);
      }
      return { ok: true, auction: this.cloneState(state) };
    });
  }

  public async tickRoom(roomId: string): Promise<{
    ticked: boolean;
    resolved: boolean;
    state: AuctionStateSnapshot;
  } | null> {
    const entry = this.rooms.get(roomId);
    if (!entry) return null;

    if (entry.state.status !== 'ACTIVE') {
      return { ticked: false, resolved: false, state: entry.state };
    }

    if (entry.state.introPhase === 'briefing') {
      return { ticked: false, resolved: false, state: entry.state };
    }

    if (entry.state.introPhase === 'countdown') {
      const endsAtMs = entry.state.introCountdownEndsAt
        ? Date.parse(entry.state.introCountdownEndsAt)
        : NaN;
      if (!Number.isNaN(endsAtMs) && Date.now() >= endsAtMs) {
        const res = await this.completePoolIntro(roomId);
        if (res.ok && res.auction.introPhase === 'none') {
          return { ticked: true, resolved: true, state: res.auction };
        }
      }
      return { ticked: false, resolved: false, state: entry.state };
    }

    const timerExpiresAtMs = entry.state.timerExpiresAt
      ? Date.parse(entry.state.timerExpiresAt)
      : NaN;
    const nextSeconds = !Number.isNaN(timerExpiresAtMs)
      ? Math.max(0, Math.ceil((timerExpiresAtMs - Date.now()) / 1000))
      : Math.max(0, entry.state.remainingSeconds - 1);
    entry.state.remainingSeconds = nextSeconds;

    if (nextSeconds === 0) {
      return this.withRoomLock(roomId, async () => {
        // Re-check authoritative wall-clock expiry inside the lock so a bid
        // that just committed isn't overwritten or falsely resolved.
        const lockedExpiresAtMs = entry.state.timerExpiresAt
          ? Date.parse(entry.state.timerExpiresAt)
          : NaN;
        if (!Number.isNaN(lockedExpiresAtMs) && Date.now() < lockedExpiresAtMs) {
          entry.state.remainingSeconds = Math.max(
            1,
            Math.ceil((lockedExpiresAtMs - Date.now()) / 1000)
          );
          return { ticked: false, resolved: false, state: entry.state };
        }
        if (entry.state.status !== 'ACTIVE' || entry.state.remainingSeconds > 0) {
          return { ticked: false, resolved: false, state: entry.state };
        }
        const player = entry.catalogById.get(entry.state.currentPlayerId);
        if (entry.hasDbSession) {
          const dbRes = await resolveCurrentLotInSession(roomId);
          if (!dbRes.ok) {
            return { ticked: false, resolved: false, state: entry.state };
          }
          this.mergeDbSnapshot(entry, dbRes.session, {
            resetTimer: true,
            preserveActivity: true,
          });
          if (dbRes.resolvedOutcome) {
            this.pushOutcomeActivity(entry.state, dbRes.resolvedOutcome, player);
          }
          this.onStateBroadcast?.(roomId, entry.state);
        } else {
          this.resolveCurrentLotInMemory(entry);
          this.onStateBroadcast?.(roomId, entry.state);
        }
        entry.state.updatedAt = new Date().toISOString();
        return {
          ticked: true,
          resolved: true,
          state: this.cloneState(entry.state),
        };
      });
    }

    const goingOnceThreshold = Math.min(
      5,
      Math.max(4, Math.floor(entry.state.timerDuration * 0.5))
    );
    if (nextSeconds <= 3) {
      entry.state.hammerStage = 2;
    } else if (nextSeconds <= goingOnceThreshold) {
      entry.state.hammerStage = 1;
    } else {
      entry.state.hammerStage = 0;
    }

    return { ticked: true, resolved: false, state: entry.state };
  }

  public disposeAll(): void {
    for (const roomId of Array.from(this.rooms.keys())) {
      this.stopTimerLoop(roomId);
    }
    this.rooms.clear();
  }

  private pushOutcomeActivity(
    state: AuctionStateSnapshot,
    outcome: {
      type: 'SOLD' | 'UNSOLD';
      playerId: string;
      playerName: string;
      price: number;
      winningFranchiseId?: string;
      addedToSetO?: boolean;
    },
    player?: Player
  ): void {
    if (outcome.type === 'SOLD') {
      const winner = state.franchises.find(
        (f) => f.id === outcome.winningFranchiseId
      );
      this.pushActivity(state, {
        id: `evt-sold-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'SOLD',
        playerId: outcome.playerId,
        playerName: outcome.playerName,
        franchiseId: winner?.id,
        actorName: winner?.shortName,
        amount: outcome.price,
        message: `SOLD! ${outcome.playerName} acquired by ${winner?.name ?? 'Winner'} for ${formatCroresShort(outcome.price)}.`,
      });
    } else {
      const setONote = outcome.addedToSetO
        ? ' Recorded in Set O (Unsold Players).'
        : player && player.cappedStatus === 'Uncapped'
        ? ' Uncapped player — excluded from Set O per rules.'
        : '';
      this.pushActivity(state, {
        id: `evt-unsold-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'UNSOLD',
        playerId: outcome.playerId,
        playerName: outcome.playerName,
        amount: 0,
        message: `UNSOLD: ${outcome.playerName} received no bids.${setONote}`,
      });
    }
  }

  private resolveCurrentLotInMemory(entry: InternalRoomAuction): void {
    const { state } = entry;
    const playerState = state.players[state.currentPlayerIndex];
    const catalogPlayer = entry.catalogById.get(state.currentPlayerId)!;

    state.remainingSeconds = 0;

    if (state.leadingFranchiseId && state.currentBid !== null) {
      const winner = state.franchises.find(
        (f) => f.id === state.leadingFranchiseId
      );
      const finalPrice = state.currentBid;

      state.status = 'SOLD';
      state.hammerStage = 3;
      playerState.status = 'SOLD';
      playerState.soldPrice = finalPrice;
      playerState.soldToFranchiseId = winner?.id;

      if (winner) {
        winner.purse = roundCrores(Math.max(0, winner.purse - finalPrice));
        winner.spent = roundCrores(winner.spent + finalPrice);
        winner.slotsFilled += 1;
        if (catalogPlayer.isOverseas) {
          winner.overseasFilled += 1;
        }
        winner.purchasedPlayers.push({
          playerId: catalogPlayer.id,
          price: finalPrice,
        });
      }

      state.lastOutcome = {
        type: 'SOLD',
        playerId: catalogPlayer.id,
        price: finalPrice,
        franchiseId: winner?.id,
      };

      this.pushOutcomeActivity(
        state,
        {
          type: 'SOLD',
          playerId: catalogPlayer.id,
          playerName: catalogPlayer.name,
          price: finalPrice,
          winningFranchiseId: winner?.id,
        },
        catalogPlayer
      );
    } else {
      state.status = 'UNSOLD';
      state.hammerStage = 0;
      playerState.status = 'UNSOLD';
      state.lastOutcome = {
        type: 'UNSOLD',
        playerId: catalogPlayer.id,
        price: 0,
      };

      let addedToSetO = false;
      if (
        catalogPlayer.cappedStatus !== 'Uncapped' &&
        catalogPlayer.setCode !== 'O' &&
        !state.setOUnSoldLog.some((item) => item.playerId === catalogPlayer.id)
      ) {
        state.setOUnSoldLog.unshift({
          playerId: catalogPlayer.id,
          playerCode: catalogPlayer.playerCode ?? catalogPlayer.id,
          playerName: catalogPlayer.name,
          originalSet: catalogPlayer.setCode ?? 'A',
          nationality: catalogPlayer.nationality,
          primaryRole: catalogPlayer.role,
          playerStatus: catalogPlayer.cappedStatus ?? 'Capped',
          basePrice: catalogPlayer.basePrice,
          basePriceInr:
            catalogPlayer.basePriceInr ??
            croresToLakhs(catalogPlayer.basePrice) * 100_000,
          auctionRemarks: `Marked Unsold at ${formatCroresShort(catalogPlayer.basePrice)}.`,
          createdAt: new Date().toISOString(),
        });
        addedToSetO = true;
      }

      this.pushOutcomeActivity(
        state,
        {
          type: 'UNSOLD',
          playerId: catalogPlayer.id,
          playerName: catalogPlayer.name,
          price: 0,
          addedToSetO,
        },
        catalogPlayer
      );
    }
  }

  private startTimerLoop(roomId: string): void {
    const entry = this.rooms.get(roomId);
    if (!entry || entry.interval) return;

    entry.interval = setInterval(async () => {
      if (entry.isTicking) return;
      entry.isTicking = true;
      try {
        const result = await this.tickRoom(roomId);
        if (!result || !result.ticked) return;

        if (!result.resolved) {
          this.onTickBroadcast?.(roomId, {
            roomId,
            remainingSeconds: result.state.remainingSeconds,
            hammerStage: result.state.hammerStage,
            status: result.state.status,
          });
        }
      } catch (err) {
        console.error(`[auction-timer] Room ${roomId} tick failed:`, err);
      } finally {
        entry.isTicking = false;
      }
    }, 1000);
  }

  private stopTimerLoop(roomId: string): void {
    const entry = this.rooms.get(roomId);
    if (entry?.interval) {
      clearInterval(entry.interval);
      entry.interval = null;
    }
  }

  private pushActivity(
    state: AuctionStateSnapshot,
    item: AuctionActivityItem
  ): void {
    state.activity = [item, ...state.activity].slice(0, 60);
  }

  private cloneState(state: AuctionStateSnapshot): AuctionStateSnapshot {
    return JSON.parse(JSON.stringify(state)) as AuctionStateSnapshot;
  }
}
