import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import {
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
  players,
  unsoldPlayersLog,
} from '@/db/schema';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  toggleReady,
} from '@/lib/services/room-service';
import {
  calculateNextValidBid,
  getNextBidIncrement,
} from '@/lib/auction-rules';
import {
  advanceNextPlayerInSession,
  placeBidInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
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

describe('Authoritative Live Auction Socket & Increment Integration', () => {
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

  async function setupStartedRoom(purse: number = 50) {
    const host = await createRoom({
      hostName: 'HostCaptain',
      roomName: 'Authoritative Arena',
      maxParticipants: 4,
      purse,
      minSquad: 11,
      maxSquad: 20,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });

    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'GuestBidder',
    });
    await selectFranchise(host.room.id, guest.participantId, 'mi');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    const guestAuctionInit = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state'
    );

    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', resolve);
    });
    expect(startAck.ok).toBe(true);

    const { auction } = await guestAuctionInit;
    return { host, guest, hostSocket, guestSocket, initialAuction: auction };
  }

  it('enforces the two-tier official bidding increment boundaries accurately', () => {
    expect(getNextBidIncrement(0.5)).toBe(0.1);
    expect(calculateNextValidBid(0.5, 0.5)).toBe(0.6);
    expect(calculateNextValidBid(0.6, 0.5)).toBe(0.7);
    expect(calculateNextValidBid(0.75, 0.5)).toBe(0.85);
    expect(calculateNextValidBid(0.9, 0.5)).toBe(1.0);
    expect(getNextBidIncrement(1.0)).toBe(0.25);
    expect(calculateNextValidBid(1.0, 1.0)).toBe(1.25);
    expect(calculateNextValidBid(1.25, 1.0)).toBe(1.5);
    expect(calculateNextValidBid(1.5, 1.0)).toBe(1.75);
    expect(calculateNextValidBid(1.75, 1.0)).toBe(2.0);
    expect(calculateNextValidBid(2.0, 2.0)).toBe(2.25);
  });

  it('initializes clean auction state, enforces official bid increments, and handles concurrent bids safely', async () => {
    const { host, guest, hostSocket, guestSocket, initialAuction } =
      await setupStartedRoom(50);

    expect(initialAuction.status).toBe('ACTIVE');
    expect(initialAuction.currentBid).toBeNull();
    expect(initialAuction.leadingFranchiseId).toBeNull();
    expect(initialAuction.franchises).toHaveLength(2);
    const openingAmount = initialAuction.nextValidBid;
    expect([0.5, 1.0, 2.0]).toContain(openingAmount);
    expect(initialAuction.setOUnSoldLog).toHaveLength(0);

    // Host opens bidding at player's base price
    const guestSeesOpen = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.currentBid === openingAmount
    );

    const openAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', { expectedAmount: openingAmount }, resolve);
    });
    expect(openAck.ok).toBe(true);
    const afterOpen = await guestSeesOpen;
    expect(afterOpen.auction.leadingFranchiseId).toBe('rcb');
    const secondExpected = calculateNextValidBid(openingAmount, openingAmount);
    expect(afterOpen.auction.nextValidBid).toBe(secondExpected);

    // Leading franchise cannot bid again consecutively
    const doubleBidAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', { expectedAmount: secondExpected }, resolve);
    });
    expect(doubleBidAck.ok).toBe(false);
    if (!doubleBidAck.ok) {
      expect(doubleBidAck.code).toBe('ALREADY_LEADING');
    }

    // Stale expectedAmount is rejected
    const staleAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:place_bid', { expectedAmount: openingAmount }, resolve);
    });
    expect(staleAck.ok).toBe(false);
    if (!staleAck.ok) {
      expect(staleAck.code).toBe('STALE_BID');
    }

    // Concurrent DB bid calls: only one can win secondExpected, the other gets STALE_BID or ALREADY_LEADING
    const [r1, r2] = await Promise.all([
      placeBidInSession(host.room.id, guest.participantId, secondExpected),
      placeBidInSession(host.room.id, guest.participantId, secondExpected),
    ]);
    const successes = [r1, r2].filter((r) => r.ok);
    const failures = [r1, r2].filter((r) => !r.ok);
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
  });

  it('resolves lot as SOLD in DB, deducts purse exactly once, and advances lot cleanly', async () => {
    const { host, hostSocket, guestSocket, initialAuction } =
      await setupStartedRoom(50);

    const openingAmount = initialAuction.nextValidBid;

    // Guest places opening bid at player's base price
    const hostSeesBid = waitForEvent<{ auction: AuctionStateSnapshot }>(
      hostSocket,
      'auction:state',
      (p) => p.auction.leadingFranchiseId === 'mi'
    );
    const bidAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:place_bid', { expectedAmount: openingAmount }, resolve);
    });
    expect(bidAck.ok).toBe(true);
    await hostSeesBid;

    // Leading franchise cannot pass
    const badPassAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:pass', resolve);
    });
    expect(badPassAck.ok).toBe(false);

    // Host passes -> since only 2 franchises, player immediately sells to mi
    const soldPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.status === 'SOLD'
    );
    const passAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:pass', resolve);
    });
    expect(passAck.ok).toBe(true);

    const { auction: soldAuction } = await soldPromise;
    expect(soldAuction.status).toBe('SOLD');
    const mum = soldAuction.franchises.find((f) => f.id === 'mi')!;
    const expectedRemainingPurse = Number((50 - openingAmount).toFixed(2));
    expect(mum.purse).toBe(expectedRemainingPurse);
    expect(mum.slotsFilled).toBe(1);
    expect(mum.purchasedPlayers).toHaveLength(1);

    // Verify DB persistence: purse deducted once and auction_players marked sold
    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    const franchiseRows = await db
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.auctionSessionId, sessionRow.id));
    const mumDb = franchiseRows.find((f) => f.franchiseId === 'mi')!;
    expect(Number(mumDb.remainingPurse)).toBe(expectedRemainingPurse);
    expect(mumDb.playersPurchased).toBe(1);

    // Resolving an already sold lot again is idempotent (no double deduction)
    await resolveCurrentLotInSession(host.room.id);
    const [mumDbAfter] = await db
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.id, mumDb.id));
    expect(Number(mumDbAfter.remainingPurse)).toBe(expectedRemainingPurse);

    // Non-host cannot advance to next player
    const guestNextAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:next_player', resolve);
    });
    expect(guestNextAck.ok).toBe(false);
    if (!guestNextAck.ok) {
      expect(guestNextAck.code).toBe('FORBIDDEN');
    }

    // Host advances to next player
    const nextLotPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.currentPlayerIndex === 1 && p.auction.status === 'ACTIVE'
    );
    const hostNextAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:next_player', resolve);
    });
    expect(hostNextAck.ok).toBe(true);
    const { auction: nextAuction } = await nextLotPromise;
    expect(nextAuction.currentBid).toBeNull();
    expect(nextAuction.leadingFranchiseId).toBeNull();
  });

  it('logs Capped unsold players to Set O and excludes Uncapped unsold players, and enforces ₹10L -> ₹1Cr transition + purse checks', async () => {
    const { host, guestSocket } = await setupStartedRoom(50);

    const [sessionRow] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));

    const joinedLots = await db
      .select({ ap: auctionPlayers, p: players })
      .from(auctionPlayers)
      .innerJoin(players, eq(auctionPlayers.playerId, players.id))
      .where(eq(auctionPlayers.auctionSessionId, sessionRow.id));

    // Ensure current active lot is a Capped ₹2Cr player before testing Set O logging
    const capped2CrLot = joinedLots.find(
      (row) => row.p.isCapped && Number(row.ap.basePrice) === 2.0
    )!;
    expect(capped2CrLot).toBeDefined();

    await db
      .update(auctionPlayers)
      .set({ status: 'upcoming' })
      .where(eq(auctionPlayers.auctionSessionId, sessionRow.id));
    await db
      .update(auctionPlayers)
      .set({ status: 'active' })
      .where(eq(auctionPlayers.id, capped2CrLot.ap.id));
    await db
      .update(auctionSessions)
      .set({ currentLotSequence: capped2CrLot.ap.sequenceNumber })
      .where(eq(auctionSessions.id, sessionRow.id));

    // 1. Resolve current Capped ₹2Cr player as UNSOLD -> should enter Set O
    const unsoldRes = await resolveCurrentLotInSession(host.room.id);
    expect(unsoldRes.ok).toBe(true);
    if (unsoldRes.ok) {
      expect(unsoldRes.resolvedOutcome?.type).toBe('UNSOLD');
      expect(unsoldRes.resolvedOutcome?.addedToSetO).toBe(true);
      expect(unsoldRes.session.setOUnSoldLog).toHaveLength(1);
    }

    // Resolving again does not duplicate Set O entry
    await resolveCurrentLotInSession(host.room.id);
    const setORows = await db.select().from(unsoldPlayersLog);
    expect(setORows).toHaveLength(1);

    // 2. Move auction session directly to an Uncapped ₹50L player to verify ₹10L increments across ₹90L -> ₹1Cr AND Uncapped exclusion from Set O
    const allSessionPlayers = await db
      .select()
      .from(auctionPlayers)
      .where(eq(auctionPlayers.auctionSessionId, sessionRow.id));

    const uncapped50LLot = allSessionPlayers.find(
      (ap) => Number(ap.basePrice) === 0.5
    )!;
    expect(uncapped50LLot).toBeDefined();

    // Mark current lot unsold & jump to uncapped 50L lot
    await db
      .update(auctionPlayers)
      .set({ status: 'active' })
      .where(eq(auctionPlayers.id, uncapped50LLot.id));
    await db
      .update(auctionSessions)
      .set({
        currentLotSequence: uncapped50LLot.sequenceNumber,
        currentBid: null,
        previousBid: null,
        leadingFranchiseId: null,
        leadingParticipantId: null,
        passedFranchiseIds: [],
      })
      .where(eq(auctionSessions.id, sessionRow.id));

    // Resolve this Uncapped player as UNSOLD -> must NOT be added to Set O!
    const uncappedUnsold = await resolveCurrentLotInSession(host.room.id);
    expect(uncappedUnsold.ok).toBe(true);
    if (uncappedUnsold.ok) {
      expect(uncappedUnsold.resolvedOutcome?.type).toBe('UNSOLD');
      expect(uncappedUnsold.resolvedOutcome?.addedToSetO).toBe(false);
    }
    const setORowsAfterUncapped = await db.select().from(unsoldPlayersLog);
    expect(setORowsAfterUncapped).toHaveLength(1);

    // Advance to next upcoming lot and test ₹50L -> ₹60L -> ... -> ₹90L -> ₹1Cr -> ₹1.25Cr
    const nextLot = await advanceNextPlayerInSession(host.room.id, host.participantId);
    expect(nextLot.ok).toBe(true);

    // Find another 0.50 Cr lot and set active for increment boundary test
    const fiftyLot2 = allSessionPlayers.find(
      (ap) =>
        Number(ap.basePrice) === 0.5 &&
        ap.id !== uncapped50LLot.id &&
        ap.id !== capped2CrLot.ap.id
    )!;
    await db
      .update(auctionPlayers)
      .set({ status: 'upcoming' })
      .where(eq(auctionPlayers.status, 'active'));
    await db
      .update(auctionPlayers)
      .set({ status: 'active' })
      .where(eq(auctionPlayers.id, fiftyLot2.id));
    await db
      .update(auctionSessions)
      .set({
        currentLotSequence: fiftyLot2.sequenceNumber,
        currentBid: null,
        previousBid: null,
        leadingFranchiseId: null,
        leadingParticipantId: null,
        passedFranchiseIds: [],
      })
      .where(eq(auctionSessions.id, sessionRow.id));

    // 0.50 -> 0.60 -> 0.70 -> 0.80 -> 0.90 -> 1.00 -> 1.25
    const steps: Array<[string, number]> = [
      [host.participantId, 0.5],
      [host.room.id ? '' : '', 0.6],
    ];
    void steps;

    // Guest is connected via guestSocket, host via hostSocket
    const b1 = await placeBidInSession(host.room.id, host.participantId, 0.5);
    expect(b1.ok).toBe(true);
    const b2 = await placeBidInSession(
      host.room.id,
      b1.ok ? b1.session.franchises.find((f) => f.participantId !== host.participantId)!.participantId : '',
      0.6
    );
    expect(b2.ok).toBe(true);
    const guestParticipantId = b1.ok
      ? b1.session.franchises.find((f) => f.participantId !== host.participantId)!.participantId
      : '';

    const b3 = await placeBidInSession(host.room.id, host.participantId, 0.7);
    expect(b3.ok).toBe(true);
    const b4 = await placeBidInSession(host.room.id, guestParticipantId, 0.8);
    expect(b4.ok).toBe(true);
    const b5 = await placeBidInSession(host.room.id, host.participantId, 0.9);
    expect(b5.ok).toBe(true);
    const b6 = await placeBidInSession(host.room.id, guestParticipantId, 1.0);
    expect(b6.ok).toBe(true);
    const b7 = await placeBidInSession(host.room.id, host.participantId, 1.25);
    expect(b7.ok).toBe(true);

    // Reject insufficient purse
    await db
      .update(auctionFranchiseStates)
      .set({ remainingPurse: '1.00' })
      .where(eq(auctionFranchiseStates.participantId, guestParticipantId));
    const poorBid = await placeBidInSession(host.room.id, guestParticipantId, 1.5);
    expect(poorBid.ok).toBe(false);
    if (!poorBid.ok) {
      expect(poorBid.code).toBe('INSUFFICIENT_PURSE');
    }

    // Disconnected participant cannot bid
    guestSocket.disconnect();
    await new Promise((r) => setTimeout(r, 150));
    const offlineBid = await placeBidInSession(host.room.id, guestParticipantId);
    expect(offlineBid.ok).toBe(false);
    if (!offlineBid.ok) {
      expect(offlineBid.code).toBe('PARTICIPANT_DISCONNECTED');
    }
  });
});
