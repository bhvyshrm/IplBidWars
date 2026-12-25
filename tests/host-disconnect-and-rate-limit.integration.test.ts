import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import { auctionSessions, participants, rooms } from '@/db/schema';
import {
  acknowledgeRules,
  createRoom,
  getRoomByCode,
  joinRoom,
  leaveRoom,
  selectFranchise,
  setParticipantPresence,
  toggleReady,
  transferHostOnDisconnect,
} from '@/lib/services/room-service';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  clearRateLimitBuckets,
  enforceKeyedRateLimit,
} from '@/lib/api/rate-limit';
import { POST as joinRoomRoute } from '@/app/api/rooms/join/route';
import { POST as soloBidRoute } from '@/app/api/single-player/[code]/bid/route';
import { POST as soloPassRoute } from '@/app/api/single-player/[code]/pass/route';
import { POST as soloAiTickRoute } from '@/app/api/single-player/[code]/ai-tick/route';
import type {
  AuctionSocketAck,
  ClientToServerEvents,
  RoomEventPayload,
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
  predicate?: (payload: T) => boolean,
  timeoutMs = 5000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, listener as never);
      reject(new Error(`Timed out waiting for socket event "${String(event)}"`));
    }, timeoutMs);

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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Phase 11.1 — Host Disconnect Grace-Period Transfer & Server-Side Rate Limiting', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  let httpServer: http.Server | null = null;
  let serverUrl = '';
  const openClients: TestClientSocket[] = [];

  async function startSocketServer(
    options: Parameters<typeof createRoomSocketServer>[1] = {}
  ) {
    httpServer = http.createServer();
    createRoomSocketServer(httpServer, {
      corsOrigin: '*',
      internalSecret: 'test-internal-secret',
      ...options,
    });
    await new Promise<void>((resolve) => {
      httpServer!.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${addr.port}`;
  }

  async function setupStartedThreePlayerRoom() {
    const host = await createRoom({
      hostName: 'HostOne',
      roomName: 'Host Transfer Arena',
      maxParticipants: 6,
      purse: 100,
      minSquad: 11,
      maxSquad: 20,
      timerSeconds: 25,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });

    const guest1 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestEarliest',
    });
    await selectFranchise(host.room.id, guest1.participantId, 'mi');

    const guest2 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestLater',
    });
    await selectFranchise(host.room.id, guest2.participantId, 'csk');

    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest1.participantId, true);
    await acknowledgeRules(host.room.id, guest2.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest1.participantId, true);
    await toggleReady(host.room.id, guest2.participantId, true);

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guest1Socket = await connectSocket(serverUrl, guest1.socketToken);
    const guest2Socket = await connectSocket(serverUrl, guest2.socketToken);
    openClients.push(hostSocket, guest1Socket, guest2Socket);

    const guest1AuctionInit = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guest1Socket,
      'auction:state'
    );
    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', resolve);
    });
    expect(startAck.ok).toBe(true);
    const { auction } = await guest1AuctionInit;

    return {
      host,
      guest1,
      guest2,
      hostSocket,
      guest1Socket,
      guest2Socket,
      initialAuction: auction,
    };
  }

  beforeEach(async () => {
    clearRateLimitBuckets();
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;
  });

  afterEach(async () => {
    for (const c of openClients) {
      if (c.connected) c.disconnect();
      c.close();
    }
    openClients.length = 0;

    if (httpServer) {
      const serverToClose = httpServer;
      httpServer = null;
      await new Promise<void>((resolve) => {
        serverToClose.close(() => resolve());
      });
    }
    clearRateLimitBuckets();
    await cleanupDb();
  });

  it('respects grace period on abrupt host disconnect during active auction, transfers once in DB before broadcast, grants new host controls, and blocks stale host privileges', async () => {
    await startSocketServer({ hostDisconnectGraceMs: 250 });
    const {
      host,
      guest1,
      hostSocket,
      guest1Socket,
      guest2Socket,
      initialAuction,
    } = await setupStartedThreePlayerRoom();

    // Place a legitimate bid before host drops so we confirm history/state survives transfer
    const bidAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:place_bid', {}, resolve);
    });
    expect(bidAck.ok).toBe(true);

    const offlinePromise = waitForEvent<RoomEventPayload>(
      guest1Socket,
      'participant:presence',
      (p) => p.participantId === host.participantId && p.isOnline === false
    );
    const guest1TransferPromise = waitForEvent<RoomEventPayload>(
      guest1Socket,
      'host:transferred'
    );
    const guest2TransferPromise = waitForEvent<RoomEventPayload>(
      guest2Socket,
      'host:transferred'
    );
    const guest2RoomStatePromise = waitForEvent<{ room: RoomEventPayload['room'] }>(
      guest2Socket,
      'room:state',
      (p) => p.room.hostParticipantId === guest1.participantId
    );

    hostSocket.disconnect();

    // Immediately after disconnect (during grace period), original host must still be host
    const offlineEvent = await offlinePromise;
    expect(offlineEvent.room.hostParticipantId).toBe(host.participantId);
    expect(
      offlineEvent.room.participants.find((p) => p.id === host.participantId)
        ?.isHost
    ).toBe(true);

    // Wait for grace period expiry and verify both remaining participants receive synchronized transfer
    const [t1, t2, rs2] = await Promise.all([
      guest1TransferPromise,
      guest2TransferPromise,
      guest2RoomStatePromise,
    ]);
    expect(t1.previousHostParticipantId).toBe(host.participantId);
    expect(t1.newHostParticipantId).toBe(guest1.participantId);
    expect(t2.newHostParticipantId).toBe(guest1.participantId);
    expect(rs2.room.hostParticipantId).toBe(guest1.participantId);

    // Verify DB persisted strictly one host before/at broadcast
    const [roomRow] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, host.room.id));
    expect(roomRow.hostParticipantId).toBe(guest1.participantId);

    const participantRows = await db
      .select()
      .from(participants)
      .where(eq(participants.roomId, host.room.id));
    const hostRows = participantRows.filter((p) => p.isHost);
    expect(hostRows).toHaveLength(1);
    expect(hostRows[0].id).toBe(guest1.participantId);

    // Auction state and current player/bid must remain intact
    const syncAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:sync', resolve);
    });
    expect(syncAck.ok).toBe(true);
    if (syncAck.ok) {
      expect(syncAck.auction.currentPlayerId).toBe(
        initialAuction.currentPlayerId
      );
      expect(syncAck.auction.leadingFranchiseId).toBe('mi');
    }

    // New host can perform authorized auction controls
    const pauseAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:pause', resolve);
    });
    expect(pauseAck.ok).toBe(true);
    if (pauseAck.ok) {
      expect(pauseAck.auction.status).toBe('PAUSED');
    }

    const resumeAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:resume', resolve);
    });
    expect(resumeAck.ok).toBe(true);
    if (resumeAck.ok) {
      expect(resumeAck.auction.status).toBe('ACTIVE');
    }

    // Old host reconnects after transfer: does NOT reclaim host and is rejected from host controls
    const reconnectStatePromise = waitForEvent<RoomEventPayload>(
      guest1Socket,
      'participant:presence',
      (p) => p.participantId === host.participantId && p.isOnline === true
    );
    const oldHostSocket2 = await connectSocket(serverUrl, host.socketToken);
    openClients.push(oldHostSocket2);
    const reconnectPresence = await reconnectStatePromise;
    expect(reconnectPresence.room.hostParticipantId).toBe(guest1.participantId);
    expect(
      reconnectPresence.room.participants.find(
        (p) => p.id === host.participantId
      )?.isHost
    ).toBe(false);

    const stalePauseAck = await new Promise<AuctionSocketAck>((resolve) => {
      oldHostSocket2.emit('auction:pause', resolve);
    });
    expect(stalePauseAck.ok).toBe(false);
    if (!stalePauseAck.ok) {
      expect(stalePauseAck.code).toBe('FORBIDDEN');
    }

    const staleNextAck = await new Promise<AuctionSocketAck>((resolve) => {
      oldHostSocket2.emit('auction:next_player', resolve);
    });
    expect(staleNextAck.ok).toBe(false);
    if (!staleNextAck.ok) {
      expect(staleNextAck.code).toBe('FORBIDDEN');
    }

    const staleEnterSetAck = await new Promise<AuctionSocketAck>((resolve) => {
      oldHostSocket2.emit('auction:enter_set', { setCode: 'B' }, resolve);
    });
    expect(staleEnterSetAck.ok).toBe(false);
    if (!staleEnterSetAck.ok) {
      expect(staleEnterSetAck.code).toBe('FORBIDDEN');
    }
  });

  it('transfers host during paused auction status and allows the new host to resume', async () => {
    await startSocketServer({ hostDisconnectGraceMs: 200 });
    const { guest1, hostSocket, guest1Socket } =
      await setupStartedThreePlayerRoom();

    const pauseAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:pause', resolve);
    });
    expect(pauseAck.ok).toBe(true);

    const transferPromise = waitForEvent<RoomEventPayload>(
      guest1Socket,
      'host:transferred'
    );
    hostSocket.disconnect();
    const transfer = await transferPromise;
    expect(transfer.newHostParticipantId).toBe(guest1.participantId);

    const resumeAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:resume', resolve);
    });
    expect(resumeAck.ok).toBe(true);
    if (resumeAck.ok) {
      expect(resumeAck.auction.status).toBe('ACTIVE');
    }
  });

  it('cancels host transfer when original host reconnects within the grace period', async () => {
    await startSocketServer({ hostDisconnectGraceMs: 350 });
    const { host, hostSocket, guest1Socket } =
      await setupStartedThreePlayerRoom();

    let transferred = false;
    guest1Socket.on('host:transferred', () => {
      transferred = true;
    });

    const offlinePromise = waitForEvent<RoomEventPayload>(
      guest1Socket,
      'participant:presence',
      (p) => p.participantId === host.participantId && p.isOnline === false
    );
    hostSocket.disconnect();
    await offlinePromise;

    await sleep(80);
    const onlinePromise = waitForEvent<RoomEventPayload>(
      guest1Socket,
      'participant:presence',
      (p) => p.participantId === host.participantId && p.isOnline === true
    );
    const reconnectedHostSocket = await connectSocket(serverUrl, host.socketToken);
    openClients.push(reconnectedHostSocket);
    await onlinePromise;

    // Wait well past the original grace period to verify timer was cancelled
    await sleep(450);
    expect(transferred).toBe(false);

    const { room } = await getRoomByCode(host.room.code);
    expect(room.hostParticipantId).toBe(host.participantId);
    expect(
      room.participants.find((p) => p.id === host.participantId)?.isHost
    ).toBe(true);

    const pauseAck = await new Promise<AuctionSocketAck>((resolve) => {
      reconnectedHostSocket.emit('auction:pause', resolve);
    });
    expect(pauseAck.ok).toBe(true);
  });

  it('blocks stale in-memory host privileges after an external DB host transfer via leaveRoom', async () => {
    await startSocketServer({ hostDisconnectGraceMs: 60_000 });
    const { host, guest1, hostSocket, guest1Socket } =
      await setupStartedThreePlayerRoom();

    const leaveRes = await leaveRoom(host.room.id, host.participantId);
    expect(leaveRes.newHostParticipantId).toBe(guest1.participantId);

    // Confirm left host was demoted in DB so strictly one host exists
    const rowsAfterLeave = await db
      .select()
      .from(participants)
      .where(eq(participants.roomId, host.room.id));
    const hostsAfterLeave = rowsAfterLeave.filter((p) => p.isHost);
    expect(hostsAfterLeave).toHaveLength(1);
    expect(hostsAfterLeave[0].id).toBe(guest1.participantId);

    // Even though hostSocket wasn't closed, stale host privilege must be rejected
    const stalePauseAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:pause', resolve);
    });
    expect(stalePauseAck.ok).toBe(false);
    if (!stalePauseAck.ok) {
      expect(stalePauseAck.code).toBe('FORBIDDEN');
    }

    const newHostPauseAck = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:pause', resolve);
    });
    expect(newHostPauseAck.ok).toBe(true);
  });

  it('transferHostOnDisconnect skips offline, AI, and left participants, guards completed/single-player rooms, and enforces single-host invariant', async () => {
    const roomRes = await createRoom({
      hostName: 'HostA',
      roomName: 'Eligibility Checks',
      maxParticipants: 6,
      purse: 100,
      minSquad: 11,
      maxSquad: 20,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const offlineGuest = await joinRoom({
      code: roomRes.room.code,
      displayName: 'OfflineGuest',
    });
    const aiLikeGuest = await joinRoom({
      code: roomRes.room.code,
      displayName: 'AiGuest',
    });
    const leftGuest = await joinRoom({
      code: roomRes.room.code,
      displayName: 'LeftGuest',
    });
    const eligibleGuest = await joinRoom({
      code: roomRes.room.code,
      displayName: 'EligibleOnline',
    });

    await setParticipantPresence(roomRes.room.id, offlineGuest.participantId, false);
    await db
      .update(participants)
      .set({ isAi: true })
      .where(eq(participants.id, aiLikeGuest.participantId));
    await db
      .update(participants)
      .set({ participantStatus: 'left', isOnline: true })
      .where(eq(participants.id, leftGuest.participantId));

    // Host still online -> no transfer
    const whileOnline = await transferHostOnDisconnect(
      roomRes.room.id,
      roomRes.participantId
    );
    expect(whileOnline.transferred).toBe(false);
    expect(whileOnline.reason).toBe('HOST_ONLINE');

    // Simulate corrupt extra isHost row and take host offline
    await setParticipantPresence(roomRes.room.id, roomRes.participantId, false);
    await db
      .update(participants)
      .set({ isHost: true })
      .where(eq(participants.id, offlineGuest.participantId));

    const transferred = await transferHostOnDisconnect(
      roomRes.room.id,
      roomRes.participantId
    );
    expect(transferred.transferred).toBe(true);
    expect(transferred.newHostParticipantId).toBe(eligibleGuest.participantId);

    const allParticipants = await db
      .select()
      .from(participants)
      .where(eq(participants.roomId, roomRes.room.id));
    expect(allParticipants.filter((p) => p.isHost).map((p) => p.id)).toEqual([
      eligibleGuest.participantId,
    ]);

    // Stale expectedOldHostId returns HOST_CHANGED
    const duplicate = await transferHostOnDisconnect(
      roomRes.room.id,
      roomRes.participantId
    );
    expect(duplicate.transferred).toBe(false);
    expect(duplicate.reason).toBe('HOST_CHANGED');

    // No eligible online humans left -> NO_ELIGIBLE_CANDIDATE
    await setParticipantPresence(roomRes.room.id, eligibleGuest.participantId, false);
    const noneEligible = await transferHostOnDisconnect(
      roomRes.room.id,
      eligibleGuest.participantId
    );
    expect(noneEligible.transferred).toBe(false);
    expect(noneEligible.reason).toBe('NO_ELIGIBLE_CANDIDATE');

    // Completed room -> ROOM_COMPLETED
    await db
      .update(rooms)
      .set({ status: 'completed' })
      .where(eq(rooms.id, roomRes.room.id));
    const completedRes = await transferHostOnDisconnect(
      roomRes.room.id,
      eligibleGuest.participantId
    );
    expect(completedRes.transferred).toBe(false);
    expect(completedRes.reason).toBe('ROOM_COMPLETED');

    // Single-player room -> SINGLE_PLAYER_ROOM
    const solo = await createSinglePlayerSession({
      playerName: 'SoloPlayer',
      franchiseId: 'mi',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });
    const soloRes = await transferHostOnDisconnect(solo.room.id, solo.participantId);
    expect(soloRes.transferred).toBe(false);
    expect(soloRes.reason).toBe('SINGLE_PLAYER_ROOM');

    // Verify set_completed auction session status (still rooms.status='starting') transfers host
    const activeRoom = await createRoom({
      hostName: 'SetHost',
      roomName: 'Set Completed Transfer',
      maxParticipants: 4,
      purse: 100,
      minSquad: 11,
      maxSquad: 20,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const setGuest = await joinRoom({
      code: activeRoom.room.code,
      displayName: 'SetGuest',
    });
    await selectFranchise(activeRoom.room.id, setGuest.participantId, 'mi');
    await acknowledgeRules(activeRoom.room.id, activeRoom.participantId, true);
    await acknowledgeRules(activeRoom.room.id, setGuest.participantId, true);
    await toggleReady(activeRoom.room.id, activeRoom.participantId, true);
    await toggleReady(activeRoom.room.id, setGuest.participantId, true);
    await db
      .update(rooms)
      .set({ status: 'starting' })
      .where(eq(rooms.id, activeRoom.room.id));
    await db.insert(auctionSessions).values({
      roomId: activeRoom.room.id,
      status: 'set_completed',
      currentLotSequence: 1,
      totalPlayers: 1,
      initialPurse: 100,
      initialPurseInr: 1_000_000_000,
      minSquadSize: 11,
      maxSquadSize: 20,
      auctionTimerDuration: 20,
      bidIncrement: '0.10',
      passedFranchiseIds: [],
    });
    await setParticipantPresence(activeRoom.room.id, activeRoom.participantId, false);
    const setCompletedTransfer = await transferHostOnDisconnect(
      activeRoom.room.id,
      activeRoom.participantId
    );
    expect(setCompletedTransfer.transferred).toBe(true);
    expect(setCompletedTransfer.newHostParticipantId).toBe(setGuest.participantId);
  });

  it('enforces server-side Socket.IO rate limits for bids, passes, and connections and recovers after window reset', async () => {
    await startSocketServer({
      rateLimits: {
        bidPerSession: { limit: 2, windowMs: 250 },
        passPerSession: { limit: 1, windowMs: 250 },
        connectionPerIp: { limit: 4, windowMs: 300 },
      },
    });

    const { hostSocket, guest1Socket, host } =
      await setupStartedThreePlayerRoom();

    // 3rd rapid bid within 250ms must be RATE_LIMITED
    const bid1 = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', {}, resolve);
    });
    expect(bid1.ok).toBe(true);

    const bid2 = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', {}, resolve);
    });
    expect(bid2.ok).toBe(false);

    const bid3 = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', {}, resolve);
    });
    expect(bid3.ok).toBe(false);
    if (!bid3.ok) {
      expect(bid3.code).toBe('RATE_LIMITED');
    }

    // 2nd rapid pass within 250ms must be RATE_LIMITED
    const pass1 = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:pass', resolve);
    });
    expect(pass1.ok).toBe(true);

    const pass2 = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:pass', resolve);
    });
    expect(pass2.ok).toBe(false);
    if (!pass2.ok) {
      expect(pass2.code).toBe('RATE_LIMITED');
    }

    // Connection flood past limit (3 already connected, 4th succeeds, 5th is rejected)
    const conn4 = await connectSocket(serverUrl, host.socketToken);
    openClients.push(conn4);
    await expect(connectSocket(serverUrl, host.socketToken)).rejects.toThrow(
      /RATE_LIMITED/
    );

    // After window resets, legitimate requests and connections succeed again
    await sleep(340);

    const passAfterReset = await new Promise<AuctionSocketAck>((resolve) => {
      guest1Socket.emit('auction:pass', resolve);
    });
    expect(passAfterReset.ok).toBe(false);
    if (!passAfterReset.ok) {
      expect(passAfterReset.code).not.toBe('RATE_LIMITED');
    }

    const bidAfterReset = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:place_bid', {}, resolve);
    });
    expect(bidAfterReset.ok).toBe(false);
    if (!bidAfterReset.ok) {
      expect(bidAfterReset.code).not.toBe('RATE_LIMITED');
    }

    const connAfterReset = await connectSocket(serverUrl, host.socketToken);
    openClients.push(connAfterReset);
    expect(connAfterReset.connected).toBe(true);
  });

  it('enforces server-side HTTP rate limits on join, single-player bid, and single-player pass routes', async () => {
    // Keyed helper throws 429 RATE_LIMITED and recovers after window reset
    enforceKeyedRateLimit({
      key: 'unit-test-key',
      limit: 1,
      windowMs: 1000,
      nowMs: 1000,
    });
    expect(() =>
      enforceKeyedRateLimit({
        key: 'unit-test-key',
        limit: 1,
        windowMs: 1000,
        nowMs: 1500,
      })
    ).toThrowError(expect.objectContaining({ code: 'RATE_LIMITED', status: 429 }));
    expect(() =>
      enforceKeyedRateLimit({
        key: 'unit-test-key',
        limit: 1,
        windowMs: 1000,
        nowMs: 2100,
      })
    ).not.toThrow();

    const host = await createRoom({
      hostName: 'JoinHost',
      roomName: 'Rate Limit Lobby',
      maxParticipants: 4,
      purse: 100,
      minSquad: 11,
      maxSquad: 20,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });

    const solo = await createSinglePlayerSession({
      playerName: 'SoloLimiter',
      franchiseId: 'mi',
      aiOpponentCount: 3,
      difficulty: 'easy',
      rulesAcknowledged: true,
    });
    const soloCookie = `${getRoomCookieName(solo.room.code)}=${solo.sessionToken}`;

    const prevEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    try {
      // Pre-fill per-room join limit from distinct IPs to verify per-room enforcement
      for (let i = 0; i < 30; i++) {
        enforceKeyedRateLimit({
          key: `join-room-code:${host.room.code}`,
          limit: 30,
          windowMs: 60_000,
        });
      }
      const joinRes = await joinRoomRoute(
        new NextRequest('http://localhost:3000/api/rooms/join', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-for': '203.0.113.10',
          },
          body: JSON.stringify({
            code: host.room.code,
            displayName: 'LateJoiner',
          }),
        })
      );
      expect(joinRes.status).toBe(429);
      const joinBody = await joinRes.json();
      expect(joinBody.code).toBe('RATE_LIMITED');

      // Exhaust single-player bid per-session limit (15 / 10s) and confirm 429 RATE_LIMITED
      let sawBidRateLimit = false;
      for (let i = 0; i < 17; i++) {
        const res = await soloBidRoute(
          new NextRequest(
            `http://localhost:3000/api/single-player/${solo.room.code}/bid`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                cookie: soloCookie,
                'x-forwarded-for': '203.0.113.20',
              },
              body: JSON.stringify({}),
            }
          ),
          { params: Promise.resolve({ code: solo.room.code }) }
        );
        if (res.status === 429) {
          const body = await res.json();
          expect(body.code).toBe('RATE_LIMITED');
          sawBidRateLimit = true;
          break;
        }
      }
      expect(sawBidRateLimit).toBe(true);

      // Exhaust single-player pass per-session limit (10 / 10s) and confirm 429 RATE_LIMITED
      let sawPassRateLimit = false;
      for (let i = 0; i < 12; i++) {
        const res = await soloPassRoute(
          new NextRequest(
            `http://localhost:3000/api/single-player/${solo.room.code}/pass`,
            {
              method: 'POST',
              headers: {
                cookie: soloCookie,
                'x-forwarded-for': '203.0.113.21',
              },
            }
          ),
          { params: Promise.resolve({ code: solo.room.code }) }
        );
        if (res.status === 429) {
          const body = await res.json();
          expect(body.code).toBe('RATE_LIMITED');
          sawPassRateLimit = true;
          break;
        }
      }
      expect(sawPassRateLimit).toBe(true);

      // AI tick endpoint must remain unthrottled so legitimate AI turns never fail with 429
      for (let i = 0; i < 5; i++) {
        const aiRes = await soloAiTickRoute(
          new NextRequest(
            `http://localhost:3000/api/single-player/${solo.room.code}/ai-tick`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                cookie: soloCookie,
                'x-forwarded-for': '203.0.113.20',
              },
              body: JSON.stringify({}),
            }
          ),
          { params: Promise.resolve({ code: solo.room.code }) }
        );
        expect(aiRes.status).not.toBe(429);
      }
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
    }
  });
});
