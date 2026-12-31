import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import { auctionSessions, rooms } from '@/db/schema';
import {
  acknowledgeRules,
  createRoom,
  getRoomByCode,
  joinRoom,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  placeBidInSession,
  setPausedInSession,
} from '@/lib/services/auction-service';
import { AuctionEngineManager } from '@/lib/realtime/auction-engine';
import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';
import type {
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

describe('Phase 18 — Server Restart Recovery, Wall-Clock Timer Sync & Graceful Shutdown', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  async function createStartedMultiplayerRoom(options?: {
    timerSeconds?: number;
    setCode?: string;
    requirePoolIntro?: boolean;
  }) {
    const host = await createRoom({
      hostName: 'HostCaptain',
      roomName: 'Recovery Arena',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: options?.timerSeconds ?? 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'GuestOne',
      franchiseId: 'mi',
    });

    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    await startAuction(host.room.id, host.participantId, {
      initialSetCode: options?.setCode ?? 'A',
      requirePoolIntro: options?.requirePoolIntro ?? false,
    });

    return { host, guest };
  }

  it('hydrates active and paused multiplayer rooms from PostgreSQL on a fresh AuctionEngineManager', async () => {
    const { host: activeHost } = await createStartedMultiplayerRoom({
      timerSeconds: 20,
    });
    const { host: pausedHost } = await createStartedMultiplayerRoom({
      timerSeconds: 20,
    });

    // Set known future timerExpiresAt on active room (~12s remaining)
    const futureExpiry = new Date(Date.now() + 12_000);
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: futureExpiry })
      .where(eq(auctionSessions.roomId, activeHost.room.id));

    // Pause second room
    const pauseRes = await setPausedInSession(
      pausedHost.room.id,
      pausedHost.participantId,
      true
    );
    expect(pauseRes.ok).toBe(true);

    // Fresh engine simulates a server restart with empty in-memory map
    const freshEngine = new AuctionEngineManager();
    try {
      const boot = await freshEngine.bootstrapActiveRoomsFromDatabase();
      expect(boot.hydratedRoomIds).toContain(activeHost.room.id);
      expect(boot.hydratedRoomIds).toContain(pausedHost.room.id);
      expect(boot.resolvedRoomIds).toHaveLength(0);

      const engineRooms = (
        freshEngine as unknown as {
          rooms: Map<
            string,
            {
              state: AuctionStateSnapshot;
              interval: ReturnType<typeof setInterval> | null;
            }
          >;
        }
      ).rooms;

      const activeEntry = engineRooms.get(activeHost.room.id);
      expect(activeEntry).toBeDefined();
      expect(activeEntry!.state.status).toBe('ACTIVE');
      expect(activeEntry!.state.remainingSeconds).toBeGreaterThanOrEqual(10);
      expect(activeEntry!.state.remainingSeconds).toBeLessThanOrEqual(13);
      expect(activeEntry!.interval).not.toBeNull();

      const pausedEntry = engineRooms.get(pausedHost.room.id);
      expect(pausedEntry).toBeDefined();
      expect(pausedEntry!.state.status).toBe('PAUSED');

      // Ticking paused room never expires it
      const pausedTick = await freshEngine.tickRoom(pausedHost.room.id);
      expect(pausedTick?.ticked).toBe(false);
      expect(pausedTick?.resolved).toBe(false);
      expect(pausedTick?.state.status).toBe('PAUSED');
    } finally {
      freshEngine.disposeAll();
    }
  });

  it('reconciles expired timerExpiresAt lots (SOLD & UNSOLD) and expired pool-intro countdowns during startup bootstrap', async () => {
    const { host: soldHost, guest: soldGuest } =
      await createStartedMultiplayerRoom({ timerSeconds: 15 });
    const { host: unsoldHost } = await createStartedMultiplayerRoom({
      timerSeconds: 15,
    });
    const { host: countdownHost } = await createStartedMultiplayerRoom({
      timerSeconds: 15,
      requirePoolIntro: true,
    });

    // Room 1: Leading bid + expired timerExpiresAt -> must resolve SOLD on boot
    const bidRes = await placeBidInSession(
      soldHost.room.id,
      soldGuest.participantId
    );
    expect(bidRes.ok).toBe(true);
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() - 5_000) })
      .where(eq(auctionSessions.roomId, soldHost.room.id));

    // Room 2: No bid + expired timerExpiresAt -> must resolve UNSOLD on boot
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() - 5_000) })
      .where(eq(auctionSessions.roomId, unsoldHost.room.id));

    // Room 3: Expired pool-intro countdown -> must transition to introPhase 'none' with fresh timerExpiresAt
    await db
      .update(auctionSessions)
      .set({
        introPhase: 'countdown',
        introCountdownEndsAt: new Date(Date.now() - 3_000),
        timerExpiresAt: null,
      })
      .where(eq(auctionSessions.roomId, countdownHost.room.id));

    const freshEngine = new AuctionEngineManager();
    try {
      const boot = await freshEngine.bootstrapActiveRoomsFromDatabase();
      expect(boot.hydratedRoomIds).toContain(soldHost.room.id);
      expect(boot.hydratedRoomIds).toContain(unsoldHost.room.id);
      expect(boot.hydratedRoomIds).toContain(countdownHost.room.id);
      expect(boot.resolvedRoomIds).toContain(soldHost.room.id);
      expect(boot.resolvedRoomIds).toContain(unsoldHost.room.id);
      expect(boot.resolvedRoomIds).not.toContain(countdownHost.room.id);

      const engineRooms = (
        freshEngine as unknown as {
          rooms: Map<string, { state: AuctionStateSnapshot }>;
        }
      ).rooms;

      const soldState = engineRooms.get(soldHost.room.id)!.state;
      expect(soldState.status).toBe('SOLD');
      expect(soldState.leadingFranchiseId).toBe('mi');

      const unsoldState = engineRooms.get(unsoldHost.room.id)!.state;
      expect(unsoldState.status).toBe('UNSOLD');

      const countdownState = engineRooms.get(countdownHost.room.id)!.state;
      expect(countdownState.introPhase).toBe('none');
      expect(countdownState.timerExpiresAt).toBeTruthy();
      expect(Date.parse(countdownState.timerExpiresAt!)).toBeGreaterThan(
        Date.now()
      );
      expect(countdownState.status).toBe('ACTIVE');
    } finally {
      freshEngine.disposeAll();
    }
  });

  it('snaps remainingSeconds and hammerStage to wall-clock timerExpiresAt in tickRoom() and resolves immediately once elapsed', async () => {
    const { host } = await createStartedMultiplayerRoom({ timerSeconds: 15 });
    const broadcasts: AuctionStateSnapshot[] = [];

    const engine = new AuctionEngineManager({
      onStateBroadcast: (_roomId, auction) => {
        broadcasts.push(auction);
      },
    });
    try {
      await engine.syncFromDatabase(host.room.id, { forceReload: true });
      const entry = (
        engine as unknown as {
          rooms: Map<string, { state: AuctionStateSnapshot }>;
        }
      ).rooms.get(host.room.id)!;

      // Simulate event-loop drift: stale remainingSeconds = 10 while wall clock is ~4s left
      entry.state.remainingSeconds = 10;
      entry.state.timerExpiresAt = new Date(Date.now() + 3_900).toISOString();

      const snapTick = await engine.tickRoom(host.room.id);
      expect(snapTick?.ticked).toBe(true);
      expect(snapTick?.resolved).toBe(false);
      expect(snapTick?.state.remainingSeconds).toBeLessThanOrEqual(4);
      expect(snapTick?.state.remainingSeconds).toBeGreaterThanOrEqual(3);
      expect(snapTick?.state.hammerStage).toBeGreaterThanOrEqual(1);
      expect(broadcasts).toHaveLength(0);

      // Now simulate timerExpiresAt already elapsed while remainingSeconds was stale at 8
      entry.state.remainingSeconds = 8;
      entry.state.timerExpiresAt = new Date(Date.now() - 500).toISOString();

      const expiredTick = await engine.tickRoom(host.room.id);
      expect(expiredTick?.ticked).toBe(true);
      expect(expiredTick?.resolved).toBe(true);
      expect(expiredTick?.state.status).toBe('UNSOLD');
      expect(broadcasts).toHaveLength(1);
    } finally {
      engine.disposeAll();
    }
  });

  it('clears pending hostDisconnectTimers and disposes timers cleanly on httpServer close', async () => {
    const httpServer = http.createServer();
    const io = createRoomSocketServer(httpServer, {
      corsOrigin: '*',
      internalSecret: 'phase18-shutdown-secret',
      hostDisconnectGraceMs: 250,
    });
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as AddressInfo;
    const serverUrl = `http://127.0.0.1:${addr.port}`;

    const host = await createRoom({
      hostName: 'ShutdownHost',
      roomName: 'Shutdown Room',
      maxParticipants: 2,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'ShutdownGuest',
      franchiseId: 'mi',
    });
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);

    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit('room:start_auction', { setCode: 'A' }, resolve);
    });
    expect(startAck.ok).toBe(true);

    // Disconnect host to arm the 250ms hostDisconnectTimer
    hostSocket.disconnect();
    await new Promise((r) => setTimeout(r, 60));

    // Gracefully close sockets and HTTP server before the 250ms grace timer fires
    guestSocket.disconnect();
    await new Promise<void>((resolve) => io.close(() => resolve()));

    // Wait well past the grace period -> host transfer MUST NOT have executed
    await new Promise((r) => setTimeout(r, 400));

    const afterClose = await getRoomByCode(host.room.code);
    expect(afterClose.room.hostParticipantId).toBe(host.participantId);

    const [roomRow] = await db
      .select()
      .from(rooms)
      .where(eq(rooms.id, host.room.id));
    expect(roomRow.hostParticipantId).toBe(host.participantId);
  });
});
