import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import { auctionSessions } from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import { getAuctionSessionByRoomCode } from '@/lib/services/auction-service';
import { POST as enterSetRoute } from '@/app/api/rooms/[code]/auction/enter-set/route';
import { POST as poolIntroStartRoute } from '@/app/api/rooms/[code]/auction/pool-intro/start/route';
import { POST as poolIntroCompleteRoute } from '@/app/api/rooms/[code]/auction/pool-intro/complete/route';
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

describe('Phase 13 (IBW-002) — REST / Socket.IO Synchronization via /internal/emit', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  let httpServer: http.Server;
  let serverUrl: string;
  let prevInternalUrl: string | undefined;
  let prevInternalSecret: string | undefined;
  const internalSecret = 'phase13-test-internal-secret';
  const openClients: TestClientSocket[] = [];

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;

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

    prevInternalUrl = process.env.SOCKET_SERVER_INTERNAL_URL;
    prevInternalSecret = process.env.INTERNAL_API_SECRET;
    process.env.SOCKET_SERVER_INTERNAL_URL = serverUrl;
    process.env.INTERNAL_API_SECRET = internalSecret;
  });

  afterEach(async () => {
    for (const c of openClients.splice(0)) {
      c.disconnect();
    }
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    if (prevInternalUrl === undefined) {
      delete process.env.SOCKET_SERVER_INTERNAL_URL;
    } else {
      process.env.SOCKET_SERVER_INTERNAL_URL = prevInternalUrl;
    }
    if (prevInternalSecret === undefined) {
      delete process.env.INTERNAL_API_SECRET;
    } else {
      process.env.INTERNAL_API_SECRET = prevInternalSecret;
    }
    await cleanupDb();
  });

  async function createStartedRoom(options?: {
    setCode?: string;
    requirePoolIntro?: boolean;
  }) {
    const host = await createRoom({
      hostName: 'SyncHost',
      roomName: 'REST Socket Sync Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'SyncGuest',
      franchiseId: 'mi',
    });

    await acknowledgeRules(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit(
        'room:start_auction',
        {
          ...(options?.setCode ? { setCode: options.setCode } : {}),
          ...(options?.requirePoolIntro ? { requirePoolIntro: true } : {}),
        },
        resolve
      );
    });
    expect(startAck.ok).toBe(true);

    return { host, guest, hostSocket, guestSocket };
  }

  it('rejects /internal/emit without valid internal API secret', async () => {
    const { host } = await createStartedRoom({ setCode: 'A' });

    const missingSecretRes = await fetch(`${serverUrl}/internal/emit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        roomId: host.room.id,
        event: 'auction:state',
        payload: {},
      }),
    });
    expect(missingSecretRes.status).toBe(401);

    const wrongSecretRes = await fetch(`${serverUrl}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': 'wrong-secret',
      },
      body: JSON.stringify({
        roomId: host.room.id,
        event: 'auction:state',
        payload: {},
      }),
    });
    expect(wrongSecretRes.status).toBe(401);
  });

  it('synchronizes REST enter-set, pool-intro start, and pool-intro complete into AuctionEngineManager with no duplicate broadcasts', async () => {
    const { host, guestSocket } = await createStartedRoom({
      setCode: 'A',
      requirePoolIntro: false,
    });
    const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;

    // Wait briefly for initial room:starting broadcasts to settle
    await new Promise((r) => setTimeout(r, 80));

    const captured: AuctionStateSnapshot[] = [];
    const onState = (payload: { auction: AuctionStateSnapshot }) => {
      captured.push(payload.auction);
    };
    guestSocket.on('auction:state', onState);

    // 1. REST enter-set into Set B with requirePoolIntro: true
    const enterRes = await enterSetRoute(
      new NextRequest(
        `http://localhost:3000/api/rooms/${host.room.code}/auction/enter-set`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            cookie: hostCookie,
          },
          body: JSON.stringify({ setCode: 'B', requirePoolIntro: true }),
        }
      ),
      { params: Promise.resolve({ code: host.room.code }) }
    );
    expect(enterRes.status).toBe(200);

    // Verify stale/forged internal webhook payload cannot overwrite DB state and produces no duplicate broadcast
    const spoofedRes = await fetch(`${serverUrl}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': internalSecret,
      },
      body: JSON.stringify({
        roomId: host.room.id,
        event: 'auction:state',
        payload: {
          auction: {
            currentSetCode: 'Z',
            currentPlayerId: 'forged-player',
          },
        },
      }),
    });
    expect(spoofedRes.status).toBe(200);
    const spoofedJson = (await spoofedRes.json()) as { deduplicated?: boolean };
    expect(spoofedJson.deduplicated).toBe(true);

    await new Promise((r) => setTimeout(r, 80));
    expect(captured).toHaveLength(1);

    const dbAfterEnter = await getAuctionSessionByRoomCode(host.room.code);
    expect(captured[0].currentSetCode).toBe('B');
    expect(captured[0].introPhase).toBe('briefing');
    expect(captured[0].currentPlayerId).toBe(
      dbAfterEnter.session?.currentPlayer?.playerId
    );
    expect(captured[0].timerDuration).toBe(
      dbAfterEnter.session?.auctionTimerDuration
    );

    // Subsequent auction:sync matches PostgreSQL exactly
    const syncAfterEnter = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:sync', resolve);
    });
    expect(syncAfterEnter.ok).toBe(true);
    if (syncAfterEnter.ok) {
      expect(syncAfterEnter.auction.currentSetCode).toBe('B');
      expect(syncAfterEnter.auction.introPhase).toBe('briefing');
      expect(syncAfterEnter.auction.currentPlayerId).toBe(
        dbAfterEnter.session?.currentPlayer?.playerId
      );
      expect(syncAfterEnter.auction.stateVersion).toBe(
        dbAfterEnter.session?.stateVersion
      );
    }

    // Wait past any stray socket emit from auction:sync before counting next mutation
    captured.length = 0;

    // 2. REST pool-intro start (called twice to ensure deduplication & no duplicate broadcast)
    const startIntroReq = () =>
      poolIntroStartRoute(
        new NextRequest(
          `http://localhost:3000/api/rooms/${host.room.code}/auction/pool-intro/start`,
          {
            method: 'POST',
            headers: { cookie: hostCookie },
          }
        ),
        { params: Promise.resolve({ code: host.room.code }) }
      );
    const startIntro1 = await startIntroReq();
    const startIntro2 = await startIntroReq();
    expect(startIntro1.status).toBe(200);
    expect(startIntro2.status).toBe(200);

    await new Promise((r) => setTimeout(r, 80));
    expect(captured).toHaveLength(1);
    expect(captured[0].introPhase).toBe('countdown');
    expect(captured[0].currentSetCode).toBe('B');

    const dbAfterStartIntro = await getAuctionSessionByRoomCode(host.room.code);
    const syncAfterStart = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:sync', resolve);
    });
    expect(syncAfterStart.ok).toBe(true);
    if (syncAfterStart.ok) {
      expect(syncAfterStart.auction.introPhase).toBe('countdown');
      expect(syncAfterStart.auction.introCountdownEndsAt).toBe(
        dbAfterStartIntro.session?.introCountdownEndsAt
      );
      expect(syncAfterStart.auction.stateVersion).toBe(
        dbAfterStartIntro.session?.stateVersion
      );
    }

    captured.length = 0;

    // Move countdown deadline into the past in DB so REST complete endpoint accepts completion
    await db
      .update(auctionSessions)
      .set({ introCountdownEndsAt: new Date(Date.now() - 1_000) })
      .where(eq(auctionSessions.roomId, host.room.id));

    // 3. REST pool-intro complete (called twice to ensure deduplication & no duplicate broadcast)
    const completeIntroReq = () =>
      poolIntroCompleteRoute(
        new NextRequest(
          `http://localhost:3000/api/rooms/${host.room.code}/auction/pool-intro/complete`,
          {
            method: 'POST',
            headers: { cookie: hostCookie },
          }
        ),
        { params: Promise.resolve({ code: host.room.code }) }
      );
    const complete1 = await completeIntroReq();
    const complete2 = await completeIntroReq();
    expect(complete1.status).toBe(200);
    expect(complete2.status).toBe(200);

    await new Promise((r) => setTimeout(r, 80));
    expect(captured).toHaveLength(1);
    expect(captured[0].introPhase).toBe('none');
    expect(captured[0].status).toBe('ACTIVE');
    expect(captured[0].remainingSeconds).toBe(20);

    const dbAfterComplete = await getAuctionSessionByRoomCode(host.room.code);
    const syncAfterComplete = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:sync', resolve);
    });
    expect(syncAfterComplete.ok).toBe(true);
    if (syncAfterComplete.ok) {
      expect(syncAfterComplete.auction.introPhase).toBe('none');
      expect(syncAfterComplete.auction.currentSetCode).toBe('B');
      expect(syncAfterComplete.auction.currentPlayerId).toBe(
        dbAfterComplete.session?.currentPlayer?.playerId
      );
      expect(syncAfterComplete.auction.stateVersion).toBe(
        dbAfterComplete.session?.stateVersion
      );
    }

    guestSocket.off('auction:state', onState);
  });

  it('keeps unused rooms initialized cleanly when startAuction occurs via REST', async () => {
    const host = await createRoom({
      hostName: 'RestStartHost',
      roomName: 'REST Start Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'RestStartGuest',
    });
    await selectFranchise(host.room.id, host.participantId, 'csk');
    await selectFranchise(host.room.id, guest.participantId, 'kkr');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(guestSocket);

    await startAuction(host.room.id, host.participantId, {
      initialSetCode: 'C',
    });

    const states: AuctionStateSnapshot[] = [];
    guestSocket.on('auction:state', (p) => states.push(p.auction));

    const emitRes = await fetch(`${serverUrl}/internal/emit`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-internal-secret': internalSecret,
      },
      body: JSON.stringify({
        roomId: host.room.id,
        event: 'auction:state',
        payload: {},
      }),
    });
    expect(emitRes.status).toBe(200);

    await new Promise((r) => setTimeout(r, 80));
    expect(states).toHaveLength(1);
    expect(states[0].currentSetCode).toBe('C');

    const dbSession = await getAuctionSessionByRoomCode(host.room.code);
    const syncAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:sync', resolve);
    });
    expect(syncAck.ok).toBe(true);
    if (syncAck.ok) {
      expect(syncAck.auction.currentPlayerId).toBe(
        dbSession.session?.currentPlayer?.playerId
      );
      expect(syncAck.auction.currentSetCode).toBe('C');
    }
  });
});
