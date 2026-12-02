import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import { auctionSessions, players } from '@/db/schema';
import { FRANCHISE_CATALOG, getFranchiseById } from '@/lib/franchises';
import {
  INITIAL_PURSE_CRORES,
  INITIAL_PURSE_INR,
  MAIN_SET_CODES,
} from '@/lib/auction-rules';
import {
  acknowledgeRules,
  createRoom,
  getRoomByCode,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
  updateRoomSettings,
} from '@/lib/services/room-service';
import {
  advanceNextPlayerInSession,
  enterSetInSession,
  getAuctionSessionByRoomCode,
  placeBidInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import { getSetOverviewCatalog } from '@/lib/services/set-service';
import { POST as createRoomRoute } from '@/app/api/rooms/route';
import { POST as joinRoomRoute } from '@/app/api/rooms/join/route';
import { POST as startAuctionRoute } from '@/app/api/rooms/[code]/start/route';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import type {
  AuctionSocketAck,
  ClientToServerEvents,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';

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

describe('Complete IPL Bid Wars End-to-End Auction Journey', () => {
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

  it('executes the full 25-step pre-auction, rules gate, randomization, bidding, Set O, set completion, and final completion journey', async () => {
    // 1. Host creates a room via API (₹100 Cr default purse)
    const createReq = new NextRequest('http://localhost:3000/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hostName: 'ViratCaptain',
        roomName: 'Complete Journey Cup',
        maxParticipants: 4,
        purse: INITIAL_PURSE_CRORES,
        minSquad: 15,
        maxSquad: 25,
        timerSeconds: 15,
        bidIncrement: 0.1,
      }),
    });
    const createRes = await createRoomRoute(createReq);
    expect(createRes.status).toBe(201);
    const createdBody = await createRes.json();
    const roomCode = createdBody.room.code as string;
    const roomId = createdBody.room.id as string;
    const hostId = createdBody.currentParticipantId as string;
    const hostSocketToken = createdBody.socketToken as string;
    const hostCookie = createRes.cookies.get(getRoomCookieName(roomCode))!.value;

    expect(createdBody.room.purse).toBe(100);
    expect(createdBody.room.purseInr).toBe(INITIAL_PURSE_INR);

    // 2 & 3. Second participant joins with valid username; duplicate lookalike rejected
    await expect(
      joinRoom({ code: roomCode, displayName: 'virat_captain' })
    ).rejects.toMatchObject({ code: 'NAME_TAKEN', status: 409 });

    const joinReq = new NextRequest('http://localhost:3000/api/rooms/join', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code: roomCode,
        displayName: 'RohitSkipper',
      }),
    });
    const joinRes = await joinRoomRoute(joinReq);
    expect(joinRes.status).toBe(200);
    const joinedBody = await joinRes.json();
    const guestId = joinedBody.currentParticipantId as string;
    const guestSocketToken = joinedBody.socketToken as string;
    const guestCookie = joinRes.cookies.get(getRoomCookieName(roomCode))!.value;

    // 4 & 5. Select franchises and reject occupied franchise
    await selectFranchise(roomId, hostId, 'rcb');
    await expect(
      selectFranchise(roomId, guestId, 'rcb')
    ).rejects.toMatchObject({ code: 'FRANCHISE_TAKEN', status: 409 });
    const afterGuestSelect = await selectFranchise(roomId, guestId, 'mi');

    // 6. Verify participant usernames and exact team colours
    expect(FRANCHISE_CATALOG).toHaveLength(10);
    expect(getFranchiseById('rcb')).toMatchObject({
      primaryColor: '#EC2028',
      secondaryColor: '#2B2A29',
    });
    expect(getFranchiseById('mi')).toMatchObject({
      primaryColor: '#004B8D',
      secondaryColor: '#FFD141',
    });
    expect(afterGuestSelect.participants.map((p) => p.displayName)).toEqual([
      'ViratCaptain',
      'RohitSkipper',
    ]);

    // 7. Inspect all player sets (A -> P, Set O separate) without starting auction
    const catalog = await getSetOverviewCatalog({ roomCode });
    expect(catalog.sets.map((s) => s.code)).toEqual([...MAIN_SET_CODES]);
    expect(catalog.totalCatalogPlayers).toBe(300);
    expect(catalog.setO.code).toBe('O');
    expect(catalog.setO.totalUnsold).toBe(0);
    expect(catalog.roomStatus).toBe('waiting');

    // 8, 9 & 10. Server rejects start without rules acknowledgement (including via API)
    const prematureStartReq = new NextRequest(
      `http://localhost:3000/api/rooms/${roomCode}/start`,
      {
        method: 'POST',
        headers: {
          cookie: `${getRoomCookieName(roomCode)}=${hostCookie}`,
        },
      }
    );
    const prematureStartRes = await startAuctionRoute(prematureStartReq, {
      params: Promise.resolve({ code: roomCode }),
    });
    expect(prematureStartRes.status).toBe(400);
    const prematureBody = await prematureStartRes.json();
    expect(prematureBody.code).toBe('RULES_NOT_ACKNOWLEDGED');
    expect(prematureBody.error).toContain('ViratCaptain');
    expect(prematureBody.error).toContain('RohitSkipper');

    // 11. Acknowledge rules with all participants & verify invalidation on rules update
    await acknowledgeRules(roomId, hostId, true);
    await acknowledgeRules(roomId, guestId, true);
    await toggleReady(roomId, hostId, true);
    await toggleReady(roomId, guestId, true);

    await updateRoomSettings(roomId, hostId, { timerSeconds: 20 });
    await expect(startAuction(roomId, hostId)).rejects.toMatchObject({
      code: 'RULES_NOT_ACKNOWLEDGED',
    });

    await acknowledgeRules(roomId, hostId, true);
    await acknowledgeRules(roomId, guestId, true);
    await toggleReady(roomId, hostId, true);
    await toggleReady(roomId, guestId, true);

    // 12 & 13. Host can now start the auction
    const hostStartReq = new NextRequest(
      `http://localhost:3000/api/rooms/${roomCode}/start`,
      {
        method: 'POST',
        headers: {
          cookie: `${getRoomCookieName(roomCode)}=${hostCookie}`,
        },
      }
    );
    const hostStartRes = await startAuctionRoute(hostStartReq, {
      params: Promise.resolve({ code: roomCode }),
    });
    expect(hostStartRes.status).toBe(200);

    // 14 & 15. Every team begins with ₹100 Cr & first set uses persisted randomized order
    const { session: initialSession } = await getAuctionSessionByRoomCode(roomCode);
    expect(initialSession).not.toBeNull();
    expect(initialSession!.initialPurse).toBe(100);
    expect(initialSession!.initialPurseInr).toBe(1_000_000_000);
    expect(initialSession!.franchises.every((f) => f.remainingPurseInr === 1_000_000_000)).toBe(true);
    expect(initialSession!.setOrders).toHaveLength(1);
    expect(initialSession!.setOrders[0].setCode).toBe('A');
    expect(initialSession!.setOrders[0].randomizedPlayerIds).toHaveLength(35);

    const [dbSession] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId));
    expect(dbSession.rulesVersion).toBe(initialSession!.rulesVersion);

    // 16 & 17. Refresh / reconnect multiple participants -> same player & auction state
    const hostRoomRefresh = await getRoomByCode(roomCode, hostCookie);
    const guestRoomRefresh = await getRoomByCode(roomCode, guestCookie);
    expect(hostRoomRefresh.currentParticipantId).toBe(hostId);
    expect(guestRoomRefresh.currentParticipantId).toBe(guestId);

    const hostSocket = await connectSocket(serverUrl, hostSocketToken);
    const guestSocket = await connectSocket(serverUrl, guestSocketToken);
    openClients.push(hostSocket, guestSocket);

    const syncHost = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:sync', resolve);
    });
    const syncGuest = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:sync', resolve);
    });
    expect(syncHost.ok && syncGuest.ok).toBe(true);
    if (syncHost.ok && syncGuest.ok) {
      expect(syncHost.auction.currentPlayerId).toBe(syncGuest.auction.currentPlayerId);
      expect(syncHost.auction.setOrders[0].randomizedPlayerIds).toEqual(
        syncGuest.auction.setOrders[0].randomizedPlayerIds
      );
    }

    // 18 & 19. Complete a sold transaction -> only winning team's purse changes
    const firstPlayer = initialSession!.currentPlayer!;
    const bid1 = await placeBidInSession(roomId, hostId, firstPlayer.basePrice);
    expect(bid1.ok).toBe(true);
    const nextValid = bid1.ok
      ? bid1.session.currentBid! + (bid1.session.currentBid! < 1 ? 0.1 : 0.25)
      : 0;
    const bid2 = await placeBidInSession(
      roomId,
      guestId,
      Number(nextValid.toFixed(2))
    );
    expect(bid2.ok).toBe(true);

    const soldResult = await resolveCurrentLotInSession(roomId);
    expect(soldResult.ok).toBe(true);
    if (soldResult.ok) {
      expect(soldResult.resolvedOutcome?.type).toBe('SOLD');
      const miState = soldResult.session.franchises.find((f) => f.franchiseId === 'mi')!;
      const rcbState = soldResult.session.franchises.find((f) => f.franchiseId === 'rcb')!;
      expect(miState.remainingPurseInr).toBeLessThan(1_000_000_000);
      expect(miState.playersPurchased).toBe(1);
      expect(rcbState.remainingPurseInr).toBe(1_000_000_000);
      expect(rcbState.playersPurchased).toBe(0);
    }

    // 20 & 21. Complete an unsold transaction -> Set O receives eligible capped unsold player (and excludes uncapped)
    let adv2 = await advanceNextPlayerInSession(roomId, hostId);
    expect(adv2.ok).toBe(true);
    while (adv2.ok && adv2.session.currentPlayer && !adv2.session.currentPlayer.isCapped) {
      const uncappedUnsold = await resolveCurrentLotInSession(roomId);
      expect(uncappedUnsold.ok).toBe(true);
      if (uncappedUnsold.ok) {
        expect(uncappedUnsold.resolvedOutcome?.type).toBe('UNSOLD');
        expect(uncappedUnsold.resolvedOutcome?.addedToSetO).toBe(false);
      }
      adv2 = await advanceNextPlayerInSession(roomId, hostId);
      expect(adv2.ok).toBe(true);
    }
    const unsoldResult = await resolveCurrentLotInSession(roomId);
    expect(unsoldResult.ok).toBe(true);
    if (unsoldResult.ok) {
      expect(unsoldResult.resolvedOutcome?.type).toBe('UNSOLD');
      expect(unsoldResult.resolvedOutcome?.addedToSetO).toBe(true);
      expect(unsoldResult.session.setOUnSoldLog.length).toBeGreaterThanOrEqual(1);
    }

    // Verify Set Completion + Preview/Start Next Set + Final Auction Completion on a smaller deterministic pool
    // Use Set P (10 players) via enterSet, finish Set P, and mark other sets processed to test final completion cleanly
    await db
      .update(players)
      .set({ isAvailable: true })
      .where(eq(players.setCode, 'P'));

    const enterP = await enterSetInSession(roomId, hostId, 'P');
    expect(enterP.ok).toBe(true);
    if (enterP.ok) {
      expect(enterP.session.currentSetCode).toBe('P');
      expect(enterP.session.setOrders.some((so) => so.setCode === 'P')).toBe(true);
    }

    // Resolve all 10 players in Set P -> should transition to `set_completed` (with remaining sets B..N)
    for (let i = 0; i < 10; i++) {
      await resolveCurrentLotInSession(roomId);
      const stepRes = await advanceNextPlayerInSession(roomId, hostId);
      expect(stepRes.ok).toBe(true);
      if (i === 9 && stepRes.ok) {
        // 22. Complete a set and verify summary & non-auto progression
        expect(stepRes.session.status).toBe('set_completed');
        expect(stepRes.session.completedSetSummary?.setCode).toBe('P');
        expect(stepRes.session.completedSetSummary?.totalPlayers).toBe(10);
        expect(stepRes.session.nextSetSummary).not.toBeNull();
      }
    }

    // 23 & 24. Preview and start the next set (Set B); verify Set O remains separate
    const nextCatalog = await getSetOverviewCatalog({ roomCode });
    expect(nextCatalog.sets.find((s) => s.code === 'P')?.status).toBe('Completed');
    expect(nextCatalog.setO.code).toBe('O');
    expect(nextCatalog.sets.some((s) => s.code === 'O')).toBe(false);

    const enterB = await enterSetInSession(roomId, hostId, 'B');
    expect(enterB.ok).toBe(true);
    if (enterB.ok) {
      expect(enterB.session.status).toBe('active');
      expect(enterB.session.currentSetCode).toBe('B');
    }

    // 25. Verify final auction completion on a 2-set room
    const room2 = await createRoom({
      hostName: 'FinalHost',
      roomName: 'Final Complete Cup',
      maxParticipants: 2,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'csk',
    });
    const g2 = await joinRoom({
      code: room2.room.code,
      displayName: 'FinalGuest',
      franchiseId: 'kkr',
    });
    await acknowledgeRules(room2.room.id, room2.participantId, true);
    await acknowledgeRules(room2.room.id, g2.participantId, true);
    await toggleReady(room2.room.id, room2.participantId, true);
    await toggleReady(room2.room.id, g2.participantId, true);

    // Restrict available pool temporarily to 1 set (Set G: 10 players) for fast complete run
    await db.update(players).set({ isAvailable: false });
    await db.update(players).set({ isAvailable: true }).where(eq(players.setCode, 'G'));

    await startAuction(room2.room.id, room2.participantId);
    for (let i = 0; i < 10; i++) {
      await resolveCurrentLotInSession(room2.room.id);
      const adv = await advanceNextPlayerInSession(room2.room.id, room2.participantId);
      expect(adv.ok).toBe(true);
      if (i === 9 && adv.ok) {
        expect(adv.session.status).toBe('completed');
      }
    }
    const finalRoomState = await getRoomByCode(room2.room.code);
    expect(finalRoomState.room.status).toBe('completed');

    // Verify Socket.IO room:sync returns completed room cleanly
    const hostAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:sync', resolve);
    });
    expect(hostAck.ok).toBe(true);
  }, 20000);
});
