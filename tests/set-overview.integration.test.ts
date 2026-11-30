import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import { auctionPlayers, auctionSessions, players, rooms } from '@/db/schema';
import { MAIN_SET_CODES, OFFICIAL_AUCTION_SETS } from '@/lib/auction-rules';
import { buildSetOverviewsFromPlayers, getSetNavigation, sortSetPlayers, toSetOverviewPlayer } from '@/lib/set-overview';
import { getSetDetailByCode, getSetOverviewCatalog } from '@/lib/services/set-service';
import { mapSessionPlayerToUiPlayer } from '@/lib/auction-mappers';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  enterSetInSession,
  placeBidInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import { GET as getSetsRoute } from '@/app/api/sets/route';
import { GET as getSetDetailRoute } from '@/app/api/sets/[setCode]/route';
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

describe('Set Overview, Preview Navigation & Synchronized Progress Integration', () => {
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
      roomName: 'Set Preview Cup',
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

  it('1, 2, 3, 4, 5. Lists all 15 sets in exact A->P sequence, keeps Set O separate, and matches DB players & counts', async () => {
    const res = await getSetsRoute(
      new NextRequest('http://localhost:3000/api/sets?includePlayers=true')
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.sets.map((s: { code: string }) => s.code)).toEqual([...MAIN_SET_CODES]);
    expect(body.sets).toHaveLength(15);
    expect(body.sets.some((s: { code: string }) => s.code === 'O')).toBe(false);
    expect(body.setO.code).toBe('O');
    expect(body.setO.totalUnsold).toBe(0);
    expect(body.totalCatalogPlayers).toBe(300);

    for (const setSummary of body.sets) {
      const meta = OFFICIAL_AUCTION_SETS.find((m) => m.code === setSummary.code)!;
      expect(setSummary.totalPlayers).toBe(meta.requiredCount);
      expect(setSummary.soldPlayers).toBe(0);
      expect(setSummary.unsoldPlayers).toBe(0);
      expect(setSummary.pendingPlayers).toBe(meta.requiredCount);
      expect(setSummary.status).toBe('Upcoming');
      expect(setSummary.previewPlayers.length).toBeGreaterThan(0);

      const distSum =
        setSummary.basePriceDistribution.price2Cr +
        setSummary.basePriceDistribution.price1Cr +
        setSummary.basePriceDistribution.price50L;
      expect(distSum).toBe(setSummary.totalPlayers);
    }

    // Verify Set A detail returns only Set A players in official catalog order (IPL-A-001..IPL-A-035)
    const setARes = await getSetDetailRoute(
      new NextRequest('http://localhost:3000/api/sets/A'),
      { params: Promise.resolve({ setCode: 'A' }) }
    );
    expect(setARes.status).toBe(200);
    const setABody = await setARes.json();
    expect(setABody.players).toHaveLength(35);
    expect(setABody.players.every((p: { setCode: string }) => p.setCode === 'A')).toBe(true);
    expect(setABody.players[0].playerCode).toBe('IPL-A-001');
    expect(setABody.players[0].name).toBe('Virat Kohli');
    expect(setABody.players[0].avatarConfig).toBeTruthy();
    expect(setABody.players[34].playerCode).toBe('IPL-A-035');
    expect(setABody.players[34].name).toBe('Vaibhav Sooryavanshi');

    // Explicit sorting option works without changing default catalog order
    const sortedByPrice = sortSetPlayers(setABody.players, 'price_desc');
    expect(sortedByPrice[0].basePrice).toBe(2);
    expect(sortedByPrice[sortedByPrice.length - 1].basePrice).toBe(0.5);

    // DB counts reflect real DB availability changes (never hardcoded)
    const [kohli] = await db
      .select()
      .from(players)
      .where(eq(players.playerCode, 'IPL-A-001'));
    await db
      .update(players)
      .set({ isAvailable: false })
      .where(eq(players.id, kohli.id));

    const updatedSetA = await getSetDetailByCode('A');
    expect(updatedSetA.set.totalPlayers).toBe(34);
  });

  it('6 & 7. Navigates Next/Previous Set across A..P cleanly without mutating or starting an auction', async () => {
    const { host } = await createReadyRoom();

    const navA = getSetNavigation('A');
    expect(navA.previousSetCode).toBeNull();
    expect(navA.nextSetCode).toBe('B');

    const navN = getSetNavigation('N');
    expect(navN.previousSetCode).toBe('M');
    expect(navN.nextSetCode).toBe('P'); // Skips Set O

    const navP = getSetNavigation('P');
    expect(navP.previousSetCode).toBe('N');
    expect(navP.nextSetCode).toBeNull();

    const navO = getSetNavigation('O');
    expect(navO.previousSetCode).toBeNull();
    expect(navO.nextSetCode).toBeNull();

    // Previewing Set A -> Set B -> Set P in the room never starts an auction
    await getSetOverviewCatalog({ roomCode: host.room.code });
    await getSetDetailByCode('A', { roomCode: host.room.code });
    await getSetDetailByCode('B', { roomCode: host.room.code });
    await getSetDetailByCode('P', { roomCode: host.room.code });

    const [roomRow] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, host.room.id));
    expect(roomRow.status).toBe('waiting');
    const sessions = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(sessions).toHaveLength(0);
  });

  it('8, 9, 10, 11. Enforces host permissions for Enter Set, syncs sold/unsold/pending & Set O across participants, and locks completed sets read-only', async () => {
    const { host, guest } = await createReadyRoom();

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    // Non-host cannot start auction into a set
    const guestStartAck = await new Promise<SocketAck>((resolve) => {
      guestSocket.emit('room:start_auction', { setCode: 'B' }, resolve);
    });
    expect(guestStartAck.ok).toBe(false);
    if (!guestStartAck.ok) {
      expect(guestStartAck.code).toBe('FORBIDDEN');
    }

    // Host starts auction in Set A
    const guestInitPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state'
    );
    const hostStartAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', { setCode: 'A' }, resolve);
    });
    expect(hostStartAck.ok).toBe(true);
    const { auction: initialAuction } = await guestInitPromise;
    expect(initialAuction.currentPlayerId).toBeTruthy();

    // Non-host cannot enter Set B during live auction
    const guestEnterAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:enter_set', { setCode: 'B' }, resolve);
    });
    expect(guestEnterAck.ok).toBe(false);
    if (!guestEnterAck.ok) {
      expect(guestEnterAck.code).toBe('FORBIDDEN');
    }

    // Cannot enter Set O
    const enterSetOAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:enter_set', { setCode: 'O' }, resolve);
    });
    expect(enterSetOAck.ok).toBe(false);
    if (!enterSetOAck.ok) {
      expect(enterSetOAck.code).toBe('INVALID_SET_CODE');
    }

    // Host places an opening bid on Lot #1 (Set A) -> cannot switch sets mid-bid
    const bidRes = await placeBidInSession(
      host.room.id,
      host.participantId,
      initialAuction.nextValidBid
    );
    expect(bidRes.ok).toBe(true);
    const midBidEnter = await enterSetInSession(host.room.id, host.participantId, 'B');
    expect(midBidEnter.ok).toBe(false);
    if (!midBidEnter.ok) {
      expect(midBidEnter.code).toBe('BIDDING_IN_PROGRESS');
    }

    // Resolve Lot #1 as SOLD to Host -> Set A should show 1 Sold, 34 Pending
    const soldRes = await resolveCurrentLotInSession(host.room.id);
    expect(soldRes.ok).toBe(true);

    // Now Host enters Set B via Socket.IO -> Guest receives synchronized auction:state in Set B
    const guestSeesSetB = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => {
        const current = p.auction.players[p.auction.currentPlayerIndex];
        return Boolean(current && p.auction.status === 'ACTIVE');
      }
    );
    const enterBAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:enter_set', { setCode: 'B' }, resolve);
    });
    expect(enterBAck.ok).toBe(true);
    const { auction: syncedSetBAuction } = await guestSeesSetB;

    // Resolve the active Set B player as UNSOLD (Capped overseas) -> enters Set O & updates Set B unsold count
    const unsoldSetB = await resolveCurrentLotInSession(host.room.id);
    expect(unsoldSetB.ok).toBe(true);

    const roomCatalog = await getSetOverviewCatalog({ roomCode: host.room.code });
    const setASummary = roomCatalog.sets.find((s) => s.code === 'A')!;
    const setBSummary = roomCatalog.sets.find((s) => s.code === 'B')!;

    expect(setASummary.totalPlayers).toBe(35);
    expect(setASummary.soldPlayers).toBe(1);
    expect(setASummary.pendingPlayers).toBe(34);
    expect(setASummary.status).toBe('In Progress');

    expect(setBSummary.totalPlayers).toBe(25);
    expect(setBSummary.unsoldPlayers).toBe(1);
    expect(setBSummary.pendingPlayers).toBe(24);
    expect(setBSummary.status).toBe('In Progress');

    expect(roomCatalog.setO.totalUnsold).toBe(1);
    expect(roomCatalog.setO.entries[0].originalSet).toBe('B');

    // Verify client-side synchronized helper produces identical counts from session snapshot
    if (unsoldSetB.ok) {
      const uiPlayers = unsoldSetB.session.players.map((sp) =>
        toSetOverviewPlayer(mapSessionPlayerToUiPlayer(sp))
      );
      const clientBuilt = buildSetOverviewsFromPlayers(uiPlayers, {
        currentPlayerId: unsoldSetB.session.currentPlayer?.playerId,
        setOUnSoldLog: unsoldSetB.session.setOUnSoldLog,
      });
      const clientSetB = clientBuilt.sets.find((s) => s.code === 'B')!;
      expect(clientSetB.unsoldPlayers).toBe(1);
      expect(clientSetB.pendingPlayers).toBe(24);
      expect(clientBuilt.setO.totalUnsold).toBe(1);
    }

    // Complete all remaining players in Set P in DB -> Set P becomes Completed & read-only
    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    const setPRows = await db
      .select({ id: auctionPlayers.id, basePrice: auctionPlayers.basePrice })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(
        and(
          eq(auctionPlayers.auctionSessionId, sessionRow.id),
          eq(players.setCode, 'P')
        )
      );
    for (const row of setPRows) {
      await db
        .update(auctionPlayers)
        .set({
          status: 'sold',
          finalSellingPrice: row.basePrice,
          winningFranchiseId: 'blr-titans',
        })
        .where(eq(auctionPlayers.id, row.id));
    }

    const completedPDetail = await getSetDetailByCode('P', {
      roomCode: host.room.code,
    });
    expect(completedPDetail.set.status).toBe('Completed');
    expect(completedPDetail.set.soldPlayers).toBe(10);
    expect(completedPDetail.set.pendingPlayers).toBe(0);

    // Completed set cannot be entered or modified via enterSetInSession
    const enterCompletedP = await enterSetInSession(
      host.room.id,
      host.participantId,
      'P'
    );
    expect(enterCompletedP.ok).toBe(false);
    if (!enterCompletedP.ok) {
      expect(enterCompletedP.code).toBe('SET_COMPLETED');
    }

    // Verify startAuction with initialSetCode starts directly in Set C
    const room2 = await createRoom({
      hostName: 'HostTwo',
      roomName: 'Set C Start Cup',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'che-royals',
    });
    const g2 = await joinRoom({ code: room2.room.code, displayName: 'GuestTwo' });
    await selectFranchise(room2.room.id, g2.participantId, 'kol-knights');
    await acknowledgeRules(room2.room.id, room2.participantId, true);
    await acknowledgeRules(room2.room.id, g2.participantId, true);
    await toggleReady(room2.room.id, room2.participantId, true);
    await toggleReady(room2.room.id, g2.participantId, true);
    await startAuction(room2.room.id, room2.participantId, { initialSetCode: 'C' });

    const room2Sets = await getSetOverviewCatalog({ roomCode: room2.room.code });
    expect(room2Sets.currentSetCode).toBe('C');
    expect(room2Sets.sets.find((s) => s.code === 'C')?.isCurrentSet).toBe(true);
    void syncedSetBAuction;
  });
});
