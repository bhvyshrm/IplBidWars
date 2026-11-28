import { MOCK_PLAYERS } from '@/lib/mock-data';
import { getFranchiseById } from '@/lib/franchises';
import {
  mapSessionPlayerToUiPlayer,
  mapSessionToAuctionStateSnapshot,
} from '@/lib/auction-mappers';
import type { Player } from '@/lib/types';
import type { PublicRoomSnapshot } from '@/lib/services/room-service';
import type { PublicAuctionSessionSnapshot } from '@/lib/services/auction-service';
import type {
  AuctionActivityItem,
  AuctionActivityType,
  AuctionFranchiseState,
  AuctionPlayerState,
  AuctionStateSnapshot,
  AuctionTimerPayload,
} from '@/lib/realtime/auction-types';

/**
 * Clean canonical demo player catalog without pre-baked simulated bids.
 * Used only in Demo Mode (/auction/demo) or when no DB session snapshot is supplied.
 */
export const AUCTION_PLAYER_CATALOG: Player[] = MOCK_PLAYERS.map((player) => ({
  ...player,
  currentBid: undefined,
  soldPrice: undefined,
  soldToFranchiseId: undefined,
  status: 'UPCOMING',
}));

function formatTimeNow(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function roundCrores(val: number): number {
  return Number(val.toFixed(2));
}

function formatCrShort(val: number): string {
  if (val < 1 && val > 0) {
    return `₹${Math.round(val * 100)} L`;
  }
  return `₹${val.toFixed(2)} Cr`;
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
  state: AuctionStateSnapshot;
  catalog: Player[];
  catalogById: Map<string, Player>;
  interval: ReturnType<typeof setInterval> | null;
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
      accentColor: meta.accentColor,
      purse: room.purse,
      spent: 0,
      totalSlots: room.maxSquad,
      minSquad: room.minSquad,
      maxOverseas: 8,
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
    message: `Auction opened for ${firstPlayer.name} at base price ${formatCrShort(firstPlayer.basePrice)}.`,
  };

  return {
    roomId: room.id,
    roomCode: room.code,
    status: 'ACTIVE',
    currentPlayerIndex: 0,
    currentPlayerId: firstPlayer.id,
    currentBid: null,
    previousBid: null,
    leadingFranchiseId: null,
    leadingParticipantId: null,
    bidIncrement: room.bidIncrement,
    nextValidBid: firstPlayer.basePrice,
    timerDuration: room.timerSeconds,
    remainingSeconds: room.timerSeconds,
    hammerStage: 0,
    passedFranchiseIds: [],
    franchises,
    players,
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
      state,
      catalog,
      catalogById,
      interval: null,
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

    // Update participant online status, manager names, and newly assigned franchises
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
      } else {
        franchise.isOnline = false;
      }
    }

    // Add any participant with a franchise not yet in state.franchises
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
        accentColor: meta.accentColor,
        purse: room.purse,
        spent: 0,
        totalSlots: room.maxSquad,
        minSquad: room.minSquad,
        maxOverseas: 8,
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

  public placeBid(
    roomId: string,
    participantId: string,
    expectedAmount?: number
  ): AuctionActionResult {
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

    const requiredBid =
      state.currentBid === null
        ? player.basePrice
        : roundCrores(state.currentBid + state.bidIncrement);

    if (
      expectedAmount !== undefined &&
      Math.abs(expectedAmount - requiredBid) > 0.001
    ) {
      return {
        ok: false,
        code: 'STALE_BID',
        error: `Bid updated! Next valid bid is ${formatCrShort(requiredBid)}.`,
      };
    }

    if (franchise.purse < requiredBid) {
      return {
        ok: false,
        code: 'INSUFFICIENT_PURSE',
        error: `Insufficient purse! Need ${formatCrShort(requiredBid)}, remaining ${formatCrShort(franchise.purse)}.`,
      };
    }

    const prevBid = state.currentBid;
    state.previousBid = prevBid;
    state.currentBid = requiredBid;
    state.leadingFranchiseId = franchise.id;
    state.leadingParticipantId = participantId;
    state.nextValidBid = roundCrores(requiredBid + state.bidIncrement);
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
          ? `${franchise.shortName} opened bidding at ${formatCrShort(requiredBid)}`
          : `${franchise.shortName} bid ${formatCrShort(requiredBid)} (from ${formatCrShort(prevBid)})`,
    });

    state.updatedAt = new Date().toISOString();
    return { ok: true, auction: this.cloneState(state) };
  }

  public passLot(roomId: string, participantId: string): AuctionActionResult {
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

    const player = entry.catalogById.get(state.currentPlayerId);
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

    // Check if all eligible non-leading franchises have now passed
    if (player && state.franchises.length > 0) {
      const eligibleOthers = state.franchises.filter((f) => {
        if (f.id === state.leadingFranchiseId) return false;
        if (f.slotsFilled >= f.totalSlots) return false;
        if (player.isOverseas && f.overseasFilled >= f.maxOverseas) return false;
        return true;
      });
      const allOthersPassed = eligibleOthers.every((f) =>
        state.passedFranchiseIds.includes(f.id)
      );
      if (allOthersPassed) {
        this.resolveCurrentLot(entry);
      }
    }

    state.updatedAt = new Date().toISOString();
    return { ok: true, auction: this.cloneState(state) };
  }

  public nextPlayer(
    roomId: string,
    participantId: string
  ): AuctionActionResult {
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
        error: 'Only the room host can advance to the next player.',
      };
    }

    if (state.status === 'ACTIVE' || state.status === 'PAUSED') {
      return {
        ok: false,
        code: 'LOT_STILL_OPEN',
        error: 'Finish the current player lot before moving to the next player.',
      };
    }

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
      message: `Auction opened for ${nextCatalogPlayer.name} at base price ${formatCrShort(nextCatalogPlayer.basePrice)}.`,
    });

    state.updatedAt = new Date().toISOString();
    return { ok: true, auction: this.cloneState(state) };
  }

  public reauctionLot(
    roomId: string,
    participantId: string
  ): AuctionActionResult {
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

    if (state.status !== 'UNSOLD') {
      return {
        ok: false,
        code: 'INVALID_STATE',
        error: 'Only an unsold player can be re-auctioned.',
      };
    }

    const playerState = state.players[state.currentPlayerIndex];
    const catalogPlayer = entry.catalogById.get(state.currentPlayerId)!;

    playerState.status = 'IN_AUCTION';
    state.status = 'ACTIVE';
    state.currentBid = null;
    state.previousBid = null;
    state.leadingFranchiseId = null;
    state.leadingParticipantId = null;
    state.nextValidBid = catalogPlayer.basePrice;
    state.remainingSeconds = state.timerDuration;
    state.hammerStage = 0;
    state.passedFranchiseIds = [];
    state.lastOutcome = null;

    this.pushActivity(state, {
      id: `evt-reauction-${Date.now()}`,
      timestamp: formatTimeNow(),
      type: 'LOT_OPEN',
      playerId: catalogPlayer.id,
      playerName: catalogPlayer.name,
      amount: catalogPlayer.basePrice,
      message: `${catalogPlayer.name} brought back to the block at ${formatCrShort(catalogPlayer.basePrice)}.`,
    });

    state.updatedAt = new Date().toISOString();
    return { ok: true, auction: this.cloneState(state) };
  }

  public setPaused(
    roomId: string,
    participantId: string,
    paused: boolean
  ): AuctionActionResult {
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
    return { ok: true, auction: this.cloneState(state) };
  }

  public tickRoom(roomId: string): {
    ticked: boolean;
    resolved: boolean;
    state: AuctionStateSnapshot;
  } | null {
    const entry = this.rooms.get(roomId);
    if (!entry) return null;

    const { state } = entry;
    if (state.status !== 'ACTIVE') {
      return { ticked: false, resolved: false, state };
    }

    const nextSeconds = Math.max(0, state.remainingSeconds - 1);
    state.remainingSeconds = nextSeconds;

    if (nextSeconds === 0) {
      this.resolveCurrentLot(entry);
      state.updatedAt = new Date().toISOString();
      return { ticked: true, resolved: true, state: this.cloneState(state) };
    }

    const goingOnceThreshold = Math.max(
      4,
      Math.floor(state.timerDuration * 0.4)
    );
    if (nextSeconds <= 3) {
      state.hammerStage = 2;
    } else if (nextSeconds <= goingOnceThreshold) {
      state.hammerStage = 1;
    } else {
      state.hammerStage = 0;
    }

    return { ticked: true, resolved: false, state };
  }

  public disposeAll(): void {
    for (const roomId of Array.from(this.rooms.keys())) {
      this.stopTimerLoop(roomId);
    }
    this.rooms.clear();
  }

  private resolveCurrentLot(entry: InternalRoomAuction): void {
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

      this.pushActivity(state, {
        id: `evt-sold-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'SOLD',
        playerId: catalogPlayer.id,
        playerName: catalogPlayer.name,
        franchiseId: winner?.id,
        actorName: winner?.shortName,
        amount: finalPrice,
        message: `SOLD! ${catalogPlayer.name} acquired by ${winner?.name ?? 'Winner'} for ${formatCrShort(finalPrice)}.`,
      });
    } else {
      state.status = 'UNSOLD';
      state.hammerStage = 0;
      playerState.status = 'UNSOLD';
      state.lastOutcome = {
        type: 'UNSOLD',
        playerId: catalogPlayer.id,
        price: 0,
      };

      this.pushActivity(state, {
        id: `evt-unsold-${Date.now()}`,
        timestamp: formatTimeNow(),
        type: 'UNSOLD',
        playerId: catalogPlayer.id,
        playerName: catalogPlayer.name,
        amount: 0,
        message: `UNSOLD: ${catalogPlayer.name} received no bids at ${formatCrShort(catalogPlayer.basePrice)}.`,
      });
    }
  }

  private startTimerLoop(roomId: string): void {
    const entry = this.rooms.get(roomId);
    if (!entry || entry.interval) return;

    entry.interval = setInterval(() => {
      const result = this.tickRoom(roomId);
      if (!result || !result.ticked) return;

      if (result.resolved) {
        this.onStateBroadcast?.(roomId, result.state);
      } else {
        this.onTickBroadcast?.(roomId, {
          roomId,
          remainingSeconds: result.state.remainingSeconds,
          hammerStage: result.state.hammerStage,
          status: result.state.status,
        });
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
