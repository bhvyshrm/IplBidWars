import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import { auctionPlayers, auctionSessions, participants } from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  getAuctionSessionByRoomId,
  reauctionLotInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import { AuctionEngineManager } from '@/lib/realtime/auction-engine';
import type { AuctionStateSnapshot, AuctionTimerPayload } from '@/lib/realtime/auction-types';
import type {
  ClientToServerEvents,
  RoomEventPayload,
  ServerToClientEvents,
  SocketAck,
} from '@/lib/realtime/events';
import { GET as listPlayersRoute } from '@/app/api/players/route';
import {
  clearRateLimitBuckets,
  setEnforceRateLimitsInTests,
} from '@/lib/api/rate-limit';
import { toAuctionMutationResponse } from '@/lib/api/route-helpers';
import {
  createRoomSchema,
  updateRoomSettingsSchema,
} from '@/lib/validation/rooms';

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

async function waitMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

describe('Phase 16 — Broadcast Deduplication, Re-Auction Guards, Set-O Auth, Validation & Vitest Hygiene', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;
    clearRateLimitBuckets();
    setEnforceRateLimitsInTests(false);
  });

  afterEach(async () => {
    setEnforceRateLimitsInTests(false);
    clearRateLimitBuckets();
    await cleanupDb();
  });

  async function createReadyMultiplayerRoom(options?: {
    timerSeconds?: number;
    maxParticipants?: number;
  }) {
    const host = await createRoom({
      hostName: 'HostCaptain',
      roomName: 'Phase 16 Arena',
      maxParticipants: options?.maxParticipants ?? 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: options?.timerSeconds ?? 5,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest1 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestOne',
      franchiseId: 'mi',
    });
    const guest2 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestTwo',
      franchiseId: 'csk',
    });

    for (const p of [host, guest1, guest2]) {
      await acknowledgeRules(host.room.id, p.participantId, true);
      await toggleReady(host.room.id, p.participantId, true);
    }

    return { host, guest1, guest2 };
  }

  describe('1. Single-Broadcast tickRoom() + startTimerLoop()', () => {
    it('emits onStateBroadcast exactly once for UNSOLD, SOLD, and countdown completion via startTimerLoop()', async () => {
      const { host, guest1 } = await createReadyMultiplayerRoom({
        timerSeconds: 5,
      });
      await startAuction(host.room.id, host.participantId, {
        initialSetCode: 'A',
      });
      const initialSession = await getAuctionSessionByRoomId(host.room.id);

      const stateBroadcasts: AuctionStateSnapshot[] = [];
      const tickBroadcasts: AuctionTimerPayload[] = [];

      const engine = new AuctionEngineManager({
        onStateBroadcast: (_roomId, auction) => {
          stateBroadcasts.push(auction);
        },
        onTickBroadcast: (_roomId, tick) => {
          tickBroadcasts.push(tick);
        },
      });

      try {
        // Case A: Non-resolving tick emits onTickBroadcast once and onStateBroadcast zero times
        engine.ensureRoomAuction(host.room, initialSession);
        // Pause timer loop check first: verify non-resolving tick emits only tick
        stateBroadcasts.length = 0;
        tickBroadcasts.length = 0;
        await waitMs(1150);
        expect(stateBroadcasts).toHaveLength(0);
        expect(tickBroadcasts.length).toBeGreaterThanOrEqual(1);

        // Case B: UNSOLD expiration via startTimerLoop() emits onStateBroadcast EXACTLY once
        const unsoldRoomState = (
          engine as unknown as {
            rooms: Map<string, { state: AuctionStateSnapshot }>;
          }
        ).rooms.get(host.room.id)!;
        stateBroadcasts.length = 0;
        unsoldRoomState.state.remainingSeconds = 1;
        unsoldRoomState.state.timerExpiresAt = new Date(
          Date.now() - 100
        ).toISOString();
        await waitMs(1250);
        expect(stateBroadcasts).toHaveLength(1);
        expect(stateBroadcasts[0].status).toBe('UNSOLD');

        // Advance to next lot, place a valid bid so expiration resolves as SOLD
        const nextRes = await engine.nextPlayer(host.room.id, host.participantId);
        expect(nextRes.ok).toBe(true);
        const bidRes = await engine.placeBid(host.room.id, guest1.participantId);
        expect(bidRes.ok).toBe(true);

        // Case C: SOLD expiration via startTimerLoop() emits onStateBroadcast EXACTLY once
        stateBroadcasts.length = 0;
        unsoldRoomState.state.remainingSeconds = 1;
        unsoldRoomState.state.timerExpiresAt = new Date(
          Date.now() - 100
        ).toISOString();
        await waitMs(1250);
        expect(stateBroadcasts).toHaveLength(1);
        expect(stateBroadcasts[0].status).toBe('SOLD');
        expect(stateBroadcasts[0].leadingFranchiseId).toBe('mi');

        // Case D: Pool intro countdown completion via startTimerLoop() emits onStateBroadcast EXACTLY once
        const enterRes = await engine.enterSet(host.room.id, host.participantId, 'B', {
          requirePoolIntro: true,
        });
        expect(enterRes.ok).toBe(true);
        const introStartRes = await engine.startPoolIntro(
          host.room.id,
          host.participantId
        );
        expect(introStartRes.ok).toBe(true);

        const expiredCountdownAt = new Date(Date.now() - 2_000);
        await db
          .update(auctionSessions)
          .set({
            introPhase: 'countdown',
            introCountdownEndsAt: expiredCountdownAt,
          })
          .where(eq(auctionSessions.roomId, host.room.id));
        unsoldRoomState.state.introPhase = 'countdown';
        unsoldRoomState.state.introCountdownEndsAt =
          expiredCountdownAt.toISOString();

        stateBroadcasts.length = 0;
        await waitMs(1250);
        expect(stateBroadcasts).toHaveLength(1);
        expect(stateBroadcasts[0].introPhase).toBe('none');
      } finally {
        engine.disposeAll();
      }
    });
  });

  describe('2. Socket Server Broadcast Deduplication', () => {
    let httpServer: http.Server;
    let serverUrl: string;
    const internalSecret = 'phase16-socket-dedup-secret';
    const openClients: TestClientSocket[] = [];

    beforeEach(async () => {
      httpServer = http.createServer();
      createRoomSocketServer(httpServer, {
        corsOrigin: '*',
        internalSecret,
      });
      await new Promise<void>((resolve) => {
        httpServer.listen(0, '127.0.0.1', () => resolve());
      });
      const addr = httpServer.address() as AddressInfo;
      serverUrl = `http://127.0.0.1:${addr.port}`;
    });

    afterEach(async () => {
      for (const c of openClients.splice(0)) {
        c.disconnect();
      }
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    });

    async function postInternalEmit(
      roomId: string,
      event: string,
      payload: Record<string, unknown>
    ) {
      const res = await fetch(`${serverUrl}/internal/emit`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-internal-secret': internalSecret,
        },
        body: JSON.stringify({ roomId, event, payload }),
      });
      expect(res.status).toBe(200);
    }

    it('emits at most 1 event per participant:joined, participant:left, offline reconnect, and extra tab connect', async () => {
      const { host, guest1, guest2 } = await createReadyMultiplayerRoom();

      const hostSocket = await connectSocket(serverUrl, host.socketToken);
      const guest1Socket = await connectSocket(serverUrl, guest1.socketToken);
      const guest2Socket = await connectSocket(serverUrl, guest2.socketToken);
      openClients.push(hostSocket, guest1Socket, guest2Socket);

      const joinedEvents: RoomEventPayload[] = [];
      const leftEvents: RoomEventPayload[] = [];
      const hostAuctionStates: AuctionStateSnapshot[] = [];

      hostSocket.on('participant:joined', (p) => joinedEvents.push(p));
      hostSocket.on('participant:left', (p) => leftEvents.push(p));
      hostSocket.on('auction:state', (p) => hostAuctionStates.push(p.auction));

      // Waiting lobby participant:joined -> exactly 1 joined event, 0 auction:state
      await postInternalEmit(host.room.id, 'participant:joined', {
        participantId: guest1.participantId,
        room: host.room,
      });
      await waitMs(120);
      expect(joinedEvents).toHaveLength(1);
      expect(hostAuctionStates).toHaveLength(0);

      // Start auction so active engine exists
      const startAck = await new Promise<SocketAck>((resolve) => {
        hostSocket.emit('room:start_auction', { setCode: 'A' }, resolve);
      });
      expect(startAck.ok).toBe(true);
      await waitMs(120);

      // Active auction participant:joined -> exactly 1 joined event and 1 auction:state
      joinedEvents.length = 0;
      hostAuctionStates.length = 0;
      const startedRoom = { ...host.room, status: 'starting' as const };
      await postInternalEmit(host.room.id, 'participant:joined', {
        participantId: guest2.participantId,
        room: startedRoom,
      });
      await waitMs(120);
      expect(joinedEvents).toHaveLength(1);
      expect(hostAuctionStates).toHaveLength(1);

      // Active auction participant:left -> exactly 1 left event (with newHostParticipantId preserved) and 1 auction:state
      leftEvents.length = 0;
      hostAuctionStates.length = 0;
      const guest1Disconnect = new Promise<void>((resolve) => {
        if (!guest1Socket.connected) resolve();
        else guest1Socket.once('disconnect', () => resolve());
      });
      await postInternalEmit(host.room.id, 'participant:left', {
        participantId: guest1.participantId,
        newHostParticipantId: host.participantId,
        room: startedRoom,
      });
      await guest1Disconnect;
      await waitMs(120);
      expect(leftEvents).toHaveLength(1);
      expect(leftEvents[0].newHostParticipantId).toBe(host.participantId);
      expect(hostAuctionStates).toHaveLength(1);

      // Offline reconnect for guest2 -> reconnecting socket gets 1 auction:state, host gets 1 auction:state
      hostAuctionStates.length = 0;
      guest2Socket.disconnect();
      await waitMs(150);
      hostAuctionStates.length = 0;

      const reconnectedStates: AuctionStateSnapshot[] = [];
      const guest2Reconnected: TestClientSocket = ioClient(serverUrl, {
        auth: { token: guest2.socketToken },
        transports: ['websocket'],
        reconnection: false,
      });
      guest2Reconnected.on('auction:state', (p) =>
        reconnectedStates.push(p.auction)
      );
      await new Promise<void>((resolve, reject) => {
        guest2Reconnected.once('connect', () => resolve());
        guest2Reconnected.once('connect_error', reject);
      });
      openClients.push(guest2Reconnected);
      await waitMs(150);
      expect(reconnectedStates).toHaveLength(1);
      expect(hostAuctionStates).toHaveLength(1);

      // Extra tab connecting while already online (wasOffline === false) -> new tab gets 1, host gets 0
      hostAuctionStates.length = 0;
      const secondTabStates: AuctionStateSnapshot[] = [];
      const secondTab: TestClientSocket = ioClient(serverUrl, {
        auth: { token: guest2.socketToken },
        transports: ['websocket'],
        reconnection: false,
      });
      secondTab.on('auction:state', (p) => secondTabStates.push(p.auction));
      await new Promise<void>((resolve, reject) => {
        secondTab.once('connect', () => resolve());
        secondTab.once('connect_error', reject);
      });
      openClients.push(secondTab);
      await waitMs(150);
      expect(secondTabStates).toHaveLength(1);
      expect(hostAuctionStates).toHaveLength(0);
    });
  });

  describe('3. reauctionLotInSession() Session-Status Guards', () => {
    it('rejects completed with AUCTION_COMPLETED (409), paused/set_completed with INVALID_STATE, and allows active unsold lot', async () => {
      const { host } = await createReadyMultiplayerRoom();
      await startAuction(host.room.id, host.participantId, {
        initialSetCode: 'A',
      });

      // Resolve current lot with zero bids so currentLot.status === 'unsold'
      const resolved = await resolveCurrentLotInSession(host.room.id);
      expect(resolved.ok).toBe(true);
      expect(resolved.ok && resolved.resolvedOutcome?.type).toBe('UNSOLD');

      const [sessionRow] = await db
        .select()
        .from(auctionSessions)
        .where(eq(auctionSessions.roomId, host.room.id));
      const [currentLot] = await db
        .select()
        .from(auctionPlayers)
        .where(
          and(
            eq(auctionPlayers.auctionSessionId, sessionRow.id),
            eq(auctionPlayers.sequenceNumber, sessionRow.currentLotSequence)
          )
        );
      expect(currentLot.status).toBe('unsold');

      // 1. completed -> AUCTION_COMPLETED (HTTP 409)
      await db
        .update(auctionSessions)
        .set({ status: 'completed' })
        .where(eq(auctionSessions.id, sessionRow.id));
      const completedRes = await reauctionLotInSession(
        host.room.id,
        host.participantId
      );
      expect(completedRes.ok).toBe(false);
      if (!completedRes.ok) {
        expect(completedRes.code).toBe('AUCTION_COMPLETED');
      }
      expect(toAuctionMutationResponse(completedRes).status).toBe(409);

      // 2. paused -> INVALID_STATE
      await db
        .update(auctionSessions)
        .set({ status: 'paused' })
        .where(eq(auctionSessions.id, sessionRow.id));
      const pausedRes = await reauctionLotInSession(
        host.room.id,
        host.participantId
      );
      expect(pausedRes.ok).toBe(false);
      if (!pausedRes.ok) {
        expect(pausedRes.code).toBe('INVALID_STATE');
      }

      // 3. set_completed -> INVALID_STATE
      await db
        .update(auctionSessions)
        .set({ status: 'set_completed' })
        .where(eq(auctionSessions.id, sessionRow.id));
      const setCompletedRes = await reauctionLotInSession(
        host.room.id,
        host.participantId
      );
      expect(setCompletedRes.ok).toBe(false);
      if (!setCompletedRes.ok) {
        expect(setCompletedRes.code).toBe('INVALID_STATE');
      }

      // 4. In-memory engine parity check for COMPLETED
      const engine = new AuctionEngineManager();
      const loadedSession = await getAuctionSessionByRoomId(host.room.id);
      const snap = engine.ensureRoomAuction(host.room, loadedSession);
      expect(snap.status).toBe('SET_COMPLETED');
      const engineMap = (
        engine as unknown as {
          rooms: Map<string, { state: AuctionStateSnapshot }>;
        }
      ).rooms;
      engineMap.get(host.room.id)!.state.status = 'COMPLETED';
      const engineCompletedRes = await engine.reauctionLot(
        host.room.id,
        host.participantId
      );
      expect(engineCompletedRes.ok).toBe(false);
      if (!engineCompletedRes.ok) {
        expect(engineCompletedRes.code).toBe('AUCTION_COMPLETED');
      }
      engine.disposeAll();

      // 5. active + unsold lot -> succeeds
      await db
        .update(auctionSessions)
        .set({ status: 'active' })
        .where(eq(auctionSessions.id, sessionRow.id));
      const okRes = await reauctionLotInSession(host.room.id, host.participantId);
      expect(okRes.ok).toBe(true);
      if (okRes.ok) {
        expect(okRes.session.status).toBe('active');
        expect(okRes.session.currentPlayer?.status).toBe('active');
      }
    });
  });

  describe('4. GET /api/players?roomCode=... Auth & Rate Limit', () => {
    it('keeps public catalog open, protects room-scoped Set O queries with 401/403/200, and enforces 429 RATE_LIMITED', async () => {
      const { host, guest1 } = await createReadyMultiplayerRoom();
      const otherRoom = await createRoom({
        hostName: 'OtherHost',
        roomName: 'Other Room',
        maxParticipants: 2,
        purse: 100,
        minSquad: 15,
        maxSquad: 25,
        timerSeconds: 15,
        bidIncrement: 0.1,
        franchiseId: 'kkr',
      });

      await startAuction(host.room.id, host.participantId, {
        initialSetCode: 'B',
      });
      const resolved = await resolveCurrentLotInSession(host.room.id);
      expect(resolved.ok).toBe(true);
      const unsoldPlayerId = resolved.ok ? resolved.resolvedOutcome?.playerId : '';

      // 1. Public catalog without roomCode (and whitespace-only roomCode) -> 200
      const publicRes = await listPlayersRoute(
        new NextRequest('http://localhost:3000/api/players?setCode=A&limit=5')
      );
      expect(publicRes.status).toBe(200);
      expect((await publicRes.json()).players.length).toBeGreaterThan(0);

      const blankCodeRes = await listPlayersRoute(
        new NextRequest('http://localhost:3000/api/players?roomCode=%20%20&limit=5')
      );
      expect(blankCodeRes.status).toBe(200);

      // 2. With roomCode and no cookie -> 401 UNAUTHORIZED
      const unauthRes = await listPlayersRoute(
        new NextRequest(
          `http://localhost:3000/api/players?unsold=true&roomCode=${host.room.code}`
        )
      );
      expect(unauthRes.status).toBe(401);
      expect((await unauthRes.json()).code).toBe('UNAUTHORIZED');

      // 3. Cross-room cookie -> 401 UNAUTHORIZED
      const otherCookie = `${getRoomCookieName(otherRoom.room.code)}=${otherRoom.sessionToken}`;
      const crossRes = await listPlayersRoute(
        new NextRequest(
          `http://localhost:3000/api/players?unsold=true&roomCode=${host.room.code}`,
          { headers: { cookie: otherCookie } }
        )
      );
      expect(crossRes.status).toBe(401);
      expect((await crossRes.json()).code).toBe('UNAUTHORIZED');

      // 4. Soft-left participant (legacy unrotated token) -> 403 FORBIDDEN
      await db
        .update(participants)
        .set({ participantStatus: 'left', isOnline: false })
        .where(eq(participants.id, guest1.participantId));
      const softLeftCookie = `${getRoomCookieName(host.room.code)}=${guest1.sessionToken}`;
      const leftRes = await listPlayersRoute(
        new NextRequest(
          `http://localhost:3000/api/players?unsold=true&roomCode=${host.room.code}`,
          { headers: { cookie: softLeftCookie } }
        )
      );
      expect(leftRes.status).toBe(403);
      expect((await leftRes.json()).code).toBe('FORBIDDEN');

      // 5. Active authenticated participant -> 200 with unsold lot
      const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
      const authRes = await listPlayersRoute(
        new NextRequest(
          `http://localhost:3000/api/players?unsold=true&roomCode=${host.room.code}`,
          { headers: { cookie: hostCookie } }
        )
      );
      expect(authRes.status).toBe(200);
      const authBody = await authRes.json();
      expect(authBody.total).toBe(1);
      expect(authBody.players[0].id).toBe(unsoldPlayerId);

      // 6. Rate-limit enforcement (60/min IP) -> 429 RATE_LIMITED + Retry-After header
      setEnforceRateLimitsInTests(true);
      let saw429 = false;
      for (let i = 0; i < 61; i++) {
        const res = await listPlayersRoute(
          new NextRequest(
            `http://localhost:3000/api/players?unsold=true&roomCode=${host.room.code}`,
            {
              headers: {
                cookie: hostCookie,
                'x-forwarded-for': '203.0.113.88',
              },
            }
          )
        );
        if (res.status === 429) {
          const body = await res.json();
          expect(body.code).toBe('RATE_LIMITED');
          expect(Number(res.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
          saw429 = true;
          break;
        }
      }
      expect(saw429).toBe(true);
    });
  });

  describe('5. Canonical maxSquad Validation Cap (25)', () => {
    const validCreateBase = {
      hostName: 'SquadHost',
      roomName: 'Squad Cap Check',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.5,
    };

    it('rejects maxSquad > 25 and minSquad >= maxSquad while accepting 25', () => {
      expect(createRoomSchema.safeParse(validCreateBase).success).toBe(true);
      expect(
        createRoomSchema.safeParse({ ...validCreateBase, maxSquad: 26 }).success
      ).toBe(false);
      expect(
        createRoomSchema.safeParse({ ...validCreateBase, maxSquad: 30 }).success
      ).toBe(false);
      expect(
        createRoomSchema.safeParse({ ...validCreateBase, minSquad: 25 }).success
      ).toBe(false);
      expect(
        createRoomSchema.safeParse({
          ...validCreateBase,
          minSquad: 24,
          maxSquad: 25,
        }).success
      ).toBe(true);

      expect(updateRoomSettingsSchema.safeParse({ maxSquad: 25 }).success).toBe(
        true
      );
      expect(updateRoomSettingsSchema.safeParse({ maxSquad: 26 }).success).toBe(
        false
      );
      expect(updateRoomSettingsSchema.safeParse({ maxSquad: 30 }).success).toBe(
        false
      );
      expect(updateRoomSettingsSchema.safeParse({ minSquad: 25 }).success).toBe(
        false
      );
      expect(
        updateRoomSettingsSchema.safeParse({ minSquad: 20, maxSquad: 18 })
          .success
      ).toBe(false);
    });
  });
});
