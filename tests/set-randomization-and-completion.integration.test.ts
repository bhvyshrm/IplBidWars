import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { and, asc, eq } from 'drizzle-orm';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import {
  auctionPlayers,
  auctionSessions,
  auctionSetOrders,
  players,
  rooms,
} from '@/db/schema';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  advanceNextPlayerInSession,
  enterSetInSession,
  getAuctionSessionByRoomCode,
  placeBidInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import {
  getSetDetailByCode,
  getSetOverviewCatalog,
} from '@/lib/services/set-service';
import { filterSetPlayers } from '@/lib/set-overview';
import { MAIN_SET_CODES } from '@/lib/auction-rules';
import type {
  AuctionSocketAck,
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';
import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';

type TestClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function connectSocket(url: string, token: string): Promise<TestClientSocket> {
  return new Promise((resolve, reject) => {
    const client: TestClientSocket = ioClient(url, {
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => {
      client.close();
      reject(err);
    });
  });
}

function waitForEvent<T>(
  socket: TestClientSocket,
  event: keyof ServerToClientEvents,
  predicate?: (payload: T) => boolean
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener as never);
      reject(new Error(`Timed out waiting for socket event "${String(event)}"`));
    }, 5000);

    const listener = (payload: T) => {
      if (!predicate || predicate(payload)) {
        clearTimeout(timer);
        socket.off(event, listener as never);
        resolve(payload);
      }
    };

    socket.on(event, listener as never);
  });
}

describe('Player List Overview, Randomization Within Sets & Set Completion Acceptance Tests', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  let httpServer: http.Server;
  let serverUrl: string;
  const openClients: TestClientSocket[] = [];

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;

    httpServer = http.createServer();
    createRoomSocketServer(httpServer, {
      corsOrigin: '*',
      internalSecret: 'test-internal-secret',
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    for (const c of openClients) {
      if (c.connected) c.disconnect();
      c.close();
    }
    openClients.length = 0;

    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
    await cleanupDb();
  });

  async function createReadyRoom() {
    const host = await createRoom({
      hostName: 'HostCaptain',
      roomName: 'Randomization & Set Completion Cup',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'blr-titans',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'GuestScout',
    });
    await selectFranchise(host.room.id, guest.participantId, 'mum-strikers');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);
    return { host, guest };
  }

  it('1 & 2. Set overview displays all and only its assigned players; search and filters work without mutating auction data', async () => {
    const setADetail = await getSetDetailByCode('A');
    expect(setADetail.players).toHaveLength(35);
    expect(setADetail.players.every((p) => p.setCode === 'A')).toBe(true);

    // Search by player name without modifying catalog
    const kohliResults = filterSetPlayers(setADetail.players, { search: 'Kohli' });
    expect(kohliResults).toHaveLength(1);
    expect(kohliResults[0].name).toBe('Virat Kohli');

    // Filter by role, nationality, priceTier, status
    const setBDetail = await getSetDetailByCode('B');
    const overseasPremium = filterSetPlayers(setBDetail.players, {
      nationality: 'Overseas',
      priceTier: 'Premium',
      role: 'Batter',
      status: 'UPCOMING',
    });
    expect(overseasPremium.length).toBeGreaterThan(0);
    expect(
      overseasPremium.every(
        (p) =>
          p.nationality === 'Overseas' &&
          p.priceTier === 'Premium' &&
          p.role === 'Batter' &&
          p.status === 'UPCOMING'
      )
    ).toBe(true);

    // Sold and unsold players are NOT hidden when status is ALL
    const simulatedMixed = setADetail.players.map((p, idx) =>
      idx === 0
        ? { ...p, status: 'SOLD' as const, soldPrice: 4.5, soldToFranchiseId: 'blr-titans' }
        : idx === 1
        ? { ...p, status: 'UNSOLD' as const }
        : idx === 2
        ? { ...p, status: 'IN_AUCTION' as const }
        : p
    );
    expect(filterSetPlayers(simulatedMixed, { status: 'ALL' })).toHaveLength(35);
    expect(filterSetPlayers(simulatedMixed, { status: 'SOLD' })).toHaveLength(1);
    expect(filterSetPlayers(simulatedMixed, { status: 'UNSOLD' })).toHaveLength(1);
    expect(filterSetPlayers(simulatedMixed, { status: 'IN_AUCTION' })).toHaveLength(1);
    expect(filterSetPlayers(simulatedMixed, { status: 'UPCOMING' })).toHaveLength(32);

    // Verify original catalog in DB untouched
    const setAAfter = await getSetDetailByCode('A');
    expect(setAAfter.players).toHaveLength(35);
  });

  it('3, 4, 5, 6. Randomizes only active set via Fisher-Yates, never mixes sets, persists across refresh/reconnect, and syncs identically to all clients', async () => {
    const { host, guest } = await createReadyRoom();

    // Previewing sets before start must NOT create any session or randomized order
    await getSetOverviewCatalog({ roomCode: host.room.code });
    await getSetDetailByCode('A', { roomCode: host.room.code });
    await getSetDetailByCode('B', { roomCode: host.room.code });
    expect(await db.select().from(auctionSetOrders)).toHaveLength(0);

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    const guestInitPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state'
    );

    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', { setCode: 'A' }, resolve);
    });
    expect(startAck.ok).toBe(true);

    const { auction: guestInitAuction } = await guestInitPromise;
    expect(guestInitAuction.currentSetCode).toBe('A');

    // Only Set A should be randomized in auction_set_orders right now; Set B..P must NOT be randomized until entered
    const ordersAfterStart = await db
      .select()
      .from(auctionSetOrders)
      .where(eq(auctionSetOrders.auctionSessionId, (await db.select().from(auctionSessions))[0].id));
    expect(ordersAfterStart).toHaveLength(1);
    expect(ordersAfterStart[0].setCode).toBe('A');

    const randomizedAIds = ordersAfterStart[0].randomizedPlayerIds;
    expect(randomizedAIds).toHaveLength(35);
    expect(new Set(randomizedAIds).size).toBe(35);

    // Every player in Set A order must belong strictly to Set A (never mixed with Set B..P)
    const masterSetA = await db
      .select()
      .from(players)
      .where(eq(players.setCode, 'A'));
    const masterSetAIds = new Set(masterSetA.map((p) => p.id));
    expect(randomizedAIds.every((id) => masterSetAIds.has(id))).toBe(true);

    // Session auction_players lots 1..35 match the exact persisted Set A randomized order
    const sessionRes = await getAuctionSessionByRoomCode(host.room.code);
    expect(sessionRes.session).not.toBeNull();
    const first35SessionIds = sessionRes.session!.players
      .slice(0, 35)
      .map((p) => p.playerId);
    expect(first35SessionIds).toEqual(randomizedAIds);

    // Remaining sets (36..300) are grouped cleanly per set without mixing sets
    const remainingPlayers = sessionRes.session!.players.slice(35);
    expect(remainingPlayers.every((p) => p.setCode !== 'A')).toBe(true);

    // Refresh / Reconnect preserves exact same current player and sequence
    const refresh1 = await getAuctionSessionByRoomCode(host.room.code);
    const refresh2 = await getAuctionSessionByRoomCode(host.room.code);
    expect(refresh1.session!.players.map((p) => p.playerId)).toEqual(
      refresh2.session!.players.map((p) => p.playerId)
    );
    expect(refresh1.session!.currentPlayer?.playerId).toBe(randomizedAIds[0]);

    // Disconnect and reconnect guest socket -> receives identical sequence & current player on auction:sync
    guestSocket.disconnect();
    const guestReconnectSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(guestReconnectSocket);
    const syncAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestReconnectSocket.emit('auction:sync', resolve);
    });
    expect(syncAck.ok).toBe(true);
    if (syncAck.ok) {
      expect(syncAck.auction.currentPlayerId).toBe(randomizedAIds[0]);
      expect(syncAck.auction.players.map((p) => p.id)).toEqual(
        guestInitAuction.players.map((p) => p.id)
      );
    }

    // Master catalog remains unmodified
    const masterAfter = await db.select().from(players).where(eq(players.setCode, 'A'));
    expect(masterAfter).toHaveLength(35);
  });

  it('7, 8, 9, 10, 11. Never re-selects sold/unsold players, triggers Set Completion only after all players in set are processed, matches DB stats, and pauses for host action', async () => {
    const { host, guest } = await createReadyRoom();
    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    const guestStartPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state'
    );
    // Start in Set G (10 players: Indian Wicketkeepers)
    await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', { setCode: 'G' }, resolve);
    });
    await guestStartPromise;

    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));

    const [setGOrder] = await db
      .select()
      .from(auctionSetOrders)
      .where(
        and(
          eq(auctionSetOrders.auctionSessionId, sessionRow.id),
          eq(auctionSetOrders.setCode, 'G')
        )
      );
    expect(setGOrder.randomizedPlayerIds).toHaveLength(10);

    const seenPlayerIds: string[] = [];
    let expectedSpent = 0;
    let expectedSold = 0;
    let expectedUnsold = 0;

    // Process all 10 players in Set G: alternate SOLD (even index) and UNSOLD (odd index)
    for (let i = 0; i < 10; i++) {
      const snap = (await getAuctionSessionByRoomCode(host.room.code)).session!;
      expect(snap.status).toBe('active');
      expect(snap.currentPlayer).not.toBeNull();
      const activePid = snap.currentPlayer!.playerId;
      expect(activePid).toBe(setGOrder.randomizedPlayerIds[i]);
      expect(seenPlayerIds).not.toContain(activePid);
      seenPlayerIds.push(activePid);

      if (i % 2 === 0) {
        const bidAmt = snap.currentPlayer!.basePrice;
        const bidRes = await placeBidInSession(host.room.id, host.participantId, bidAmt);
        expect(bidRes.ok).toBe(true);
        const soldRes = await resolveCurrentLotInSession(host.room.id);
        expect(soldRes.ok).toBe(true);
        expectedSold++;
        expectedSpent = Number((expectedSpent + bidAmt).toFixed(2));
      } else {
        const unsoldRes = await resolveCurrentLotInSession(host.room.id);
        expect(unsoldRes.ok).toBe(true);
        expectedUnsold++;
      }

      if (i < 9) {
        // Still players remaining in Set G -> must NOT trigger SET_COMPLETED yet
        const advRes = await advanceNextPlayerInSession(host.room.id, host.participantId);
        expect(advRes.ok).toBe(true);
        if (advRes.ok) {
          expect(advRes.session.status).toBe('active');
        }
      }
    }

    expect(new Set(seenPlayerIds).size).toBe(10);

    // Advancing after the 10th (last) player in Set G triggers SET_COMPLETED exactly once across all sockets
    const capturedStates: AuctionStateSnapshot[] = [];
    const onGuestState = (payload: { auction: AuctionStateSnapshot }) => {
      capturedStates.push(payload.auction);
    };
    guestSocket.on('auction:state', onGuestState);

    const completeAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:next_player', resolve);
    });
    expect(completeAck.ok).toBe(true);
    if (completeAck.ok) {
      expect(completeAck.auction.status).toBe('SET_COMPLETED');
      expect(completeAck.auction.currentSetCode).toBe('G');
      expect(completeAck.auction.nextSetSummary?.code).toBe('H');
    }

    // Duplicate next_player while already SET_COMPLETED must stay idempotent without extra broadcasts
    const duplicateAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:next_player', resolve);
    });
    expect(duplicateAck.ok).toBe(true);
    if (duplicateAck.ok) {
      expect(duplicateAck.auction.status).toBe('SET_COMPLETED');
      expect(duplicateAck.auction.currentSetCode).toBe('G');
    }

    await new Promise((r) => setTimeout(r, 150));
    guestSocket.off('auction:state', onGuestState);

    expect(capturedStates).toHaveLength(1);
    const guestCompletedState = capturedStates[0];
    expect(guestCompletedState.status).toBe('SET_COMPLETED');
    expect(capturedStates.some((s) => s.status === 'ACTIVE')).toBe(false);
    expect(guestCompletedState.completedSetSummary).toEqual({
      setCode: 'G',
      setName: 'Set G — Indian Wicketkeepers',
      setCategory: 'Indian Wicketkeepers',
      totalPlayers: 10,
      soldPlayers: expectedSold,
      unsoldPlayers: expectedUnsold,
      remainingInSet: 0,
      remainingInPool: 290,
      totalAmountSpent: expectedSpent,
    });
    // Next set in A..P sequence after G is H (never Set O)
    expect(guestCompletedState.nextSetSummary?.code).toBe('H');
    expect(guestCompletedState.nextSetSummary?.totalPlayers).toBe(10);

    // Subsequent auction:sync must also report SET_COMPLETED (not stale ACTIVE)
    const syncWhilePaused = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:sync', resolve);
    });
    expect(syncWhilePaused.ok).toBe(true);
    if (syncWhilePaused.ok) {
      expect(syncWhilePaused.auction.status).toBe('SET_COMPLETED');
      expect(syncWhilePaused.auction.currentSetCode).toBe('G');
    }

    // Bidding is frozen while SET_COMPLETED
    const bidWhileFrozen = await placeBidInSession(host.room.id, host.participantId);
    expect(bidWhileFrozen.ok).toBe(false);
    if (!bidWhileFrozen.ok) {
      expect(bidWhileFrozen.code).toBe('LOT_NOT_ACTIVE');
    }

    // Calling advanceNextPlayerInSession again is idempotent and does NOT auto-start Set H
    const idempotentAdv = await advanceNextPlayerInSession(host.room.id, host.participantId);
    expect(idempotentAdv.ok).toBe(true);
    if (idempotentAdv.ok) {
      expect(idempotentAdv.session.status).toBe('set_completed');
      expect(idempotentAdv.session.currentSetCode).toBe('G');
    }

    // Non-host CANNOT start Set H
    const guestEnterH = await enterSetInSession(host.room.id, guest.participantId, 'H');
    expect(guestEnterH.ok).toBe(false);
    if (!guestEnterH.ok) {
      expect(guestEnterH.code).toBe('FORBIDDEN');
    }

    // Host clicks Continue to Next Set (Set H) -> randomizes Set H once and broadcasts ACTIVE state
    const guestSetHPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.status === 'ACTIVE' && p.auction.currentSetCode === 'H'
    );
    const hostEnterHAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:enter_set', { setCode: 'H' }, resolve);
    });
    expect(hostEnterHAck.ok).toBe(true);
    const { auction: syncedH } = await guestSetHPromise;
    expect(syncedH.currentSetCode).toBe('H');
    // Verify the first player opened in Set H matches the authoritative DB active player
    const dbAfterEnterH = await getAuctionSessionByRoomCode(host.room.code);
    expect(syncedH.currentPlayerId).toBe(dbAfterEnterH.session?.currentPlayer?.playerId);
    expect(dbAfterEnterH.session?.currentPlayer?.setCode).toBe('H');
    expect(dbAfterEnterH.session?.currentPlayer?.playerCode).toBe('IPL-H-001');

    // Concurrent enterSet calls for Set H must be idempotent and never re-shuffle
    const [orderHBefore] = await db
      .select()
      .from(auctionSetOrders)
      .where(
        and(
          eq(auctionSetOrders.auctionSessionId, sessionRow.id),
          eq(auctionSetOrders.setCode, 'H')
        )
      );
    await enterSetInSession(host.room.id, host.participantId, 'H');
    const [orderHAfter] = await db
      .select()
      .from(auctionSetOrders)
      .where(
        and(
          eq(auctionSetOrders.auctionSessionId, sessionRow.id),
          eq(auctionSetOrders.setCode, 'H')
        )
      );
    expect(orderHAfter.randomizedPlayerIds).toEqual(orderHBefore.randomizedPlayerIds);

    // Set O remains excluded from MAIN_SET_CODES
    expect(MAIN_SET_CODES.includes('O' as never)).toBe(false);
  });

  it('12. Final main set transitions to overall COMPLETED screen (and keeps Set O separate)', async () => {
    const { host, guest } = await createReadyRoom();
    await startAuction(host.room.id, host.participantId, { initialSetCode: 'P' });

    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));

    // Mark all sets A..N as already processed (sold) so Set P is the final remaining main set
    const nonPLots = await db
      .select({ id: auctionPlayers.id, basePrice: auctionPlayers.basePrice })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(eq(auctionPlayers.auctionSessionId, sessionRow.id));

    const pLots = await db
      .select({ ap: auctionPlayers, p: players })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, sessionRow.id),
          eq(players.setCode, 'P')
        )
      )
      .orderBy(asc(auctionPlayers.sequenceNumber));

    const pLotIds = new Set(pLots.map((r) => r.ap.id));
    for (const lot of nonPLots) {
      if (!pLotIds.has(lot.id)) {
        await db
          .update(auctionPlayers)
          .set({
            status: 'sold',
            finalSellingPrice: lot.basePrice,
            winningFranchiseId: 'blr-titans',
          })
          .where(eq(auctionPlayers.id, lot.id));
      }
    }

    // Mark all Set P lots except the final active lot as unsold, keeping 1 active lot in Set P
    const activePLot = pLots.find((r) => r.ap.status === 'active')!;
    for (const row of pLots) {
      if (row.ap.id !== activePLot.ap.id) {
        await db
          .update(auctionPlayers)
          .set({ status: 'unsold' })
          .where(eq(auctionPlayers.id, row.ap.id));
      }
    }

    // Resolve the final Set P player as SOLD
    await placeBidInSession(host.room.id, guest.participantId, Number(activePLot.ap.basePrice));
    const resolvedFinal = await resolveCurrentLotInSession(host.room.id);
    expect(resolvedFinal.ok).toBe(true);

    // Advance after final main set -> transitions to overall COMPLETED (with nextSetSummary = null)
    const completedRes = await advanceNextPlayerInSession(host.room.id, host.participantId);
    expect(completedRes.ok).toBe(true);
    if (completedRes.ok) {
      expect(completedRes.session.status).toBe('completed');
      expect(completedRes.session.currentSetCode).toBe('P');
      expect(completedRes.session.nextSetSummary).toBeNull();
      expect(completedRes.session.completedSetSummary).not.toBeNull();
      expect(completedRes.session.completedSetSummary?.setCode).toBe('P');
      expect(completedRes.session.completedSetSummary?.remainingInPool).toBe(0);
    }

    const [roomAfter] = await db.select().from(rooms).where(eq(rooms.id, host.room.id));
    expect(roomAfter.status).toBe('completed');
  });

  it('IBW-001: Socket next_player emits COMPLETED exactly once without fall-through or stale ACTIVE broadcast', async () => {
    const { host, guest } = await createReadyRoom();
    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', { setCode: 'P' }, resolve);
    });

    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));

    const pLots = await db
      .select({ ap: auctionPlayers, p: players })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, sessionRow.id),
          eq(players.setCode, 'P')
        )
      )
      .orderBy(asc(auctionPlayers.sequenceNumber));

    const activePLot = pLots.find((r) => r.ap.status === 'active')!;
    const allLots = await db
      .select({ id: auctionPlayers.id })
      .from(auctionPlayers)
      .where(eq(auctionPlayers.auctionSessionId, sessionRow.id));

    for (const lot of allLots) {
      if (lot.id !== activePLot.ap.id) {
        await db
          .update(auctionPlayers)
          .set({ status: 'unsold' })
          .where(eq(auctionPlayers.id, lot.id));
      }
    }

    const resolveAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', { expectedAmount: Number(activePLot.ap.basePrice) }, resolve);
    });
    expect(resolveAck.ok).toBe(true);
    const passAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:pass', resolve);
    });
    expect(passAck.ok).toBe(true);

    const captured: AuctionStateSnapshot[] = [];
    const listener = (payload: { auction: AuctionStateSnapshot }) => {
      captured.push(payload.auction);
    };
    guestSocket.on('auction:state', listener);

    const finalAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:next_player', resolve);
    });
    expect(finalAck.ok).toBe(true);
    if (finalAck.ok) {
      expect(finalAck.auction.status).toBe('COMPLETED');
      expect(finalAck.auction.nextSetSummary).toBeNull();
      expect(finalAck.auction.currentSetCode).toBe('P');
    }

    // Duplicate next_player call while COMPLETED stays idempotent with no extra broadcast
    const repeatAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:next_player', resolve);
    });
    expect(repeatAck.ok).toBe(true);
    if (repeatAck.ok) {
      expect(repeatAck.auction.status).toBe('COMPLETED');
    }

    await new Promise((r) => setTimeout(r, 150));
    guestSocket.off('auction:state', listener);

    expect(captured).toHaveLength(1);
    expect(captured[0].status).toBe('COMPLETED');
    expect(captured.some((s) => s.status === 'ACTIVE')).toBe(false);

    const syncAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:sync', resolve);
    });
    expect(syncAck.ok).toBe(true);
    if (syncAck.ok) {
      expect(syncAck.auction.status).toBe('COMPLETED');
    }
  });
});
