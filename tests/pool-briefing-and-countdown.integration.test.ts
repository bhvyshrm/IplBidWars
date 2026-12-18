import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { io as ioClient, type Socket } from 'socket.io-client';
import { setupTestDatabase } from './helpers/test-db';
import { createRoomSocketServer } from '../server/create-socket-server';
import type { AppDatabase } from '@/db';
import { auctionSessions } from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  mapSessionPlayerToUiPlayer,
  mapSessionToAuctionStateSnapshot,
} from '@/lib/auction-mappers';
import { buildPoolBriefingData } from '@/lib/pool-briefing';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  completePoolIntroCountdownInSession,
  enterSetInSession,
  placeBidInSession,
  reauctionLotInSession,
  resolveCurrentLotInSession,
  startPoolIntroCountdownInSession,
} from '@/lib/services/auction-service';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  toggleReady,
} from '@/lib/services/room-service';
import {
  createSinglePlayerSession,
  getSinglePlayerSessionState,
} from '@/lib/services/single-player-service';
import { POST as createSpSessionRoute } from '@/app/api/single-player/sessions/route';
import { GET as getSpSessionRoute } from '@/app/api/single-player/[code]/route';
import { POST as spStartIntroRoute } from '@/app/api/single-player/[code]/pool-intro/start/route';
import { POST as spCompleteIntroRoute } from '@/app/api/single-player/[code]/pool-intro/complete/route';
import { POST as spEnterSetRoute } from '@/app/api/single-player/[code]/enter-set/route';
import { POST as spReauctionRoute } from '@/app/api/single-player/[code]/reauction/route';
import { POST as spResolveRoute } from '@/app/api/single-player/[code]/resolve/route';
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

describe('Pre-Auction Pool Briefing, 5s Countdown & Resume Integration', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;
  let httpServer: http.Server;
  let serverUrl: string;
  const openClients: TestClientSocket[] = [];

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    db = setup.db;
    cleanupDb = setup.cleanup;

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

  it('builds accurate duplicate-free briefings for Marquee, Set transitions (excluding sold/unsold), and Unsold Reauction', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'BriefingCaptain',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
      requirePoolIntro: true,
    });

    const initialAuction = mapSessionToAuctionStateSnapshot(created.session);
    const catalog = created.session.players.map(mapSessionPlayerToUiPlayer);

    // 1. Marquee opening round briefing
    expect(initialAuction.introPhase).toBe('briefing');
    expect(initialAuction.introPoolType).toBe('marquee');
    expect(initialAuction.introPoolCode).toBe('MQ');
    expect(created.session.timerExpiresAt).toBeNull();
    expect(created.session.nextAiActionAt).toBeNull();

    const mqBriefing = buildPoolBriefingData(initialAuction, catalog);
    expect(mqBriefing.poolType).toBe('marquee');
    expect(mqBriefing.badgeLabel).toBe('MARQUEE');
    expect(mqBriefing.stats.totalPlayers).toBeGreaterThan(0);
    expect(mqBriefing.players).toHaveLength(mqBriefing.stats.totalPlayers);
    expect(new Set(mqBriefing.players.map((p) => p.id)).size).toBe(
      mqBriefing.players.length
    );
    expect(mqBriefing.players.every((p) => p.auctionTier === 'MARQUEE')).toBe(
      true
    );
    expect(
      mqBriefing.stats.batters +
        mqBriefing.stats.bowlers +
        mqBriefing.stats.allRounders +
        mqBriefing.stats.wicketkeepers
    ).toBe(mqBriefing.stats.totalPlayers);

    // Complete MQ intro, resolve Lot 1 (a Marquee Set A player if present, or any MQ player) as UNSOLD
    await startPoolIntroCountdownInSession(
      created.room.id,
      created.participantId
    );
    await completePoolIntroCountdownInSession(created.room.id, {
      forceComplete: true,
    });
    const firstMqPlayerId = created.session.currentPlayer!.playerId;
    const firstMqOriginalSet = created.session.currentPlayer!.setCode;
    const unsoldRes = await resolveCurrentLotInSession(created.room.id);
    expect(unsoldRes.ok).toBe(true);

    // 2. Unsold-player reauction briefing shows ONLY the actual unsold player
    const reauctionRes = await reauctionLotInSession(
      created.room.id,
      created.participantId,
      { requirePoolIntro: true }
    );
    expect(reauctionRes.ok).toBe(true);
    if (!reauctionRes.ok) throw new Error(reauctionRes.error);

    expect(reauctionRes.session.introPhase).toBe('briefing');
    expect(reauctionRes.session.introPoolType).toBe('reauction');
    const reauctionAuction = mapSessionToAuctionStateSnapshot(
      reauctionRes.session
    );
    const reauctionCatalog = reauctionRes.session.players.map(
      mapSessionPlayerToUiPlayer
    );
    const reauctionBriefing = buildPoolBriefingData(
      reauctionAuction,
      reauctionCatalog
    );
    expect(reauctionBriefing.poolType).toBe('reauction');
    expect(reauctionBriefing.players).toHaveLength(1);
    expect(reauctionBriefing.players[0].id).toBe(firstMqPlayerId);

    // Complete reauction countdown & resolve Lot 1 as UNSOLD again
    await startPoolIntroCountdownInSession(
      created.room.id,
      created.participantId
    );
    await completePoolIntroCountdownInSession(created.room.id, {
      forceComplete: true,
    });
    await resolveCurrentLotInSession(created.room.id);

    // 3. Enter original set of that already-auctioned MQ player -> briefing MUST exclude that already-auctioned player!
    const enterSetRes = await enterSetInSession(
      created.room.id,
      created.participantId,
      firstMqOriginalSet,
      { requirePoolIntro: true }
    );
    expect(enterSetRes.ok).toBe(true);
    if (!enterSetRes.ok) throw new Error(enterSetRes.error);

    expect(enterSetRes.session.introPhase).toBe('briefing');
    const setAuction = mapSessionToAuctionStateSnapshot(enterSetRes.session);
    const setCatalog = enterSetRes.session.players.map(
      mapSessionPlayerToUiPlayer
    );
    const setBriefing = buildPoolBriefingData(setAuction, setCatalog);
    expect(setBriefing.poolCode).toBe(firstMqOriginalSet);
    expect(setBriefing.players.some((p) => p.id === firstMqPlayerId)).toBe(
      false
    );
    expect(new Set(setBriefing.players.map((p) => p.id)).size).toBe(
      setBriefing.players.length
    );
  });

  it('enforces single-player briefing/countdown gates, blocks early AI bids, prevents double-start, and resumes safely across refreshes', async () => {
    const createRes = await createSpSessionRoute(
      new NextRequest('http://localhost:3000/api/single-player/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'CountdownHero',
          franchiseId: 'mi',
          aiOpponentCount: 3,
          difficulty: 'hard',
          rulesAcknowledged: true,
          initialSetCode: 'G',
          requirePoolIntro: true,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const code = created.room.code as string;
    const roomId = created.room.id as string;
    const sessionId = created.session.id as string;
    const cookie = createRes.cookies.get(getRoomCookieName(code))!.value;
    const cookieHeader = `${getRoomCookieName(code)}=${cookie}`;

    expect(created.auction.introPhase).toBe('briefing');
    expect(created.auction.introPoolCode).toBe('G');
    expect(created.session.timerExpiresAt).toBeNull();

    // Refresh while in briefing -> remains in briefing (never auto-starts)
    const refreshBriefingRes = await getSpSessionRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${code}`, {
        method: 'GET',
        headers: { cookie: cookieHeader },
      }),
      { params: Promise.resolve({ code }) }
    );
    const refreshBriefingJson = await refreshBriefingRes.json();
    expect(refreshBriefingJson.auction.introPhase).toBe('briefing');

    // AI cannot bid during briefing even with forceImmediate
    const aiDuringBriefing = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(aiDuringBriefing.ok).toBe(true);
    if (aiDuringBriefing.ok) {
      expect(aiDuringBriefing.acted).toBe(false);
      expect(aiDuringBriefing.reason).toBe('NOT_ACTIVE');
    }

    // Human cannot bid during briefing
    const bidDuringBriefing = await placeBidInSession(
      roomId,
      created.currentParticipantId
    );
    expect(bidDuringBriefing.ok).toBe(false);
    if (!bidDuringBriefing.ok) {
      expect(bidDuringBriefing.code).toBe('POOL_INTRO_ACTIVE');
    }

    // Click START AUCTION -> starts 5-second countdown
    const startRes = await spStartIntroRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/pool-intro/start`,
        {
          method: 'POST',
          headers: { cookie: cookieHeader },
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    expect(startRes.status).toBe(200);
    const startJson = await startRes.json();
    expect(startJson.auction.introPhase).toBe('countdown');
    const originalEndsAt = startJson.auction.introCountdownEndsAt as string;
    expect(originalEndsAt).toBeTruthy();

    // Double-click START AUCTION -> idempotent, never resets countdown
    const doubleClickRes = await spStartIntroRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/pool-intro/start`,
        {
          method: 'POST',
          headers: { cookie: cookieHeader },
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    expect(doubleClickRes.status).toBe(200);
    const doubleClickJson = await doubleClickRes.json();
    expect(doubleClickJson.auction.introCountdownEndsAt).toBe(originalEndsAt);

    // AI cannot bid during active countdown
    const aiDuringCountdown = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(aiDuringCountdown.ok).toBe(true);
    if (aiDuringCountdown.ok) {
      expect(aiDuringCountdown.acted).toBe(false);
      expect(aiDuringCountdown.reason).toBe('NOT_ACTIVE');
    }

    // Premature complete before 5s finishes is rejected
    const earlyCompleteRes = await spCompleteIntroRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/pool-intro/complete`,
        {
          method: 'POST',
          headers: { cookie: cookieHeader },
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    expect(earlyCompleteRes.status).toBe(409);

    // Simulate 5 seconds having elapsed and verify refresh auto-reconciles smoothly to live arena
    await db
      .update(auctionSessions)
      .set({ introCountdownEndsAt: new Date(Date.now() - 200) })
      .where(eq(auctionSessions.id, sessionId));

    const resumedAfterExpiry = await getSinglePlayerSessionState(code, cookie);
    expect(resumedAfterExpiry.session.introPhase).toBe('none');
    expect(resumedAfterExpiry.session.currentLotSequence).toBe(1);
    expect(resumedAfterExpiry.session.timerExpiresAt).toBeTruthy();
    expect(resumedAfterExpiry.session.nextAiActionAt).toBeTruthy();
    // First AI turn has a think buffer >= ~2000ms so user sees the first player before AI bids
    const aiDelayMs =
      Date.parse(resumedAfterExpiry.session.nextAiActionAt!) - Date.now();
    expect(aiDelayMs).toBeGreaterThan(1500);

    // Refresh again -> never replays briefing or countdown
    const secondResume = await getSinglePlayerSessionState(code, cookie);
    expect(secondResume.session.introPhase).toBe('none');
    expect(secondResume.session.currentLotSequence).toBe(1);

    // Resolve Lot 1 -> Next-set transition to Set P with requirePoolIntro enters briefing
    await spResolveRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/resolve`,
        {
          method: 'POST',
          headers: { cookie: cookieHeader },
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    const enterPRes = await spEnterSetRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/enter-set`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', cookie: cookieHeader },
          body: JSON.stringify({ setCode: 'P', requirePoolIntro: true }),
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    expect(enterPRes.status).toBe(200);
    const enterPJson = await enterPRes.json();
    expect(enterPJson.auction.introPhase).toBe('briefing');
    expect(enterPJson.auction.introPoolCode).toBe('P');
    expect(enterPJson.session.nextAiActionAt).toBeNull();

    // Unsold -> reauction with requirePoolIntro enters briefing
    await startPoolIntroCountdownInSession(roomId, created.currentParticipantId);
    await completePoolIntroCountdownInSession(roomId, {
      forceComplete: true,
    });
    await spResolveRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/resolve`,
        {
          method: 'POST',
          headers: { cookie: cookieHeader },
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    const reauctionRes = await spReauctionRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/reauction`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', cookie: cookieHeader },
          body: JSON.stringify({ requirePoolIntro: true }),
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    expect(reauctionRes.status).toBe(200);
    const reauctionJson = await reauctionRes.json();
    expect(reauctionJson.auction.introPhase).toBe('briefing');
    expect(reauctionJson.auction.introPoolType).toBe('reauction');
  });

  it('synchronizes multiplayer briefing, countdown, and live transition across host and guest sockets', async () => {
    const host = await createRoom({
      hostName: 'HostSkipper',
      roomName: 'Broadcast Intro Arena',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'GuestOwner',
    });
    await selectFranchise(host.room.id, guest.participantId, 'mi');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    const hostSocket = await connectSocket(serverUrl, host.socketToken);
    const guestSocket = await connectSocket(serverUrl, guest.socketToken);
    openClients.push(hostSocket, guestSocket);

    const guestInitPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.introPhase === 'briefing'
    );

    const startAck = await new Promise<SocketAck>((resolve) => {
      hostSocket.emit(
        'room:start_auction',
        { setCode: 'G', requirePoolIntro: true },
        resolve
      );
    });
    expect(startAck.ok).toBe(true);
    const { auction: guestBriefing } = await guestInitPromise;
    expect(guestBriefing.introPhase).toBe('briefing');
    expect(guestBriefing.introPoolCode).toBe('G');

    // Non-host cannot trigger countdown start
    const guestStartAck = await new Promise<AuctionSocketAck>((resolve) => {
      guestSocket.emit('auction:start_pool_intro', resolve);
    });
    expect(guestStartAck.ok).toBe(false);
    if (!guestStartAck.ok) {
      expect(guestStartAck.code).toBe('FORBIDDEN');
    }

    // Host starts countdown -> guest receives countdown broadcast
    const guestCountdownPromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.introPhase === 'countdown'
    );
    const hostCountdownAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:start_pool_intro', resolve);
    });
    expect(hostCountdownAck.ok).toBe(true);
    const { auction: guestCountdown } = await guestCountdownPromise;
    expect(guestCountdown.introPhase).toBe('countdown');
    expect(guestCountdown.introCountdownEndsAt).toBeTruthy();

    // Bids blocked while countdown is active
    const bidBlockedAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit(
        'auction:place_bid',
        { expectedAmount: guestCountdown.nextValidBid },
        resolve
      );
    });
    expect(bidBlockedAck.ok).toBe(false);
    if (!bidBlockedAck.ok) {
      expect(bidBlockedAck.code).toBe('POOL_INTRO_ACTIVE');
    }

    // Simulate countdown completion via DB timestamp + complete_pool_intro socket event
    await db
      .update(auctionSessions)
      .set({ introCountdownEndsAt: new Date(Date.now() - 200) })
      .where(eq(auctionSessions.roomId, host.room.id));

    const guestLivePromise = waitForEvent<{ auction: AuctionStateSnapshot }>(
      guestSocket,
      'auction:state',
      (p) => p.auction.introPhase === 'none'
    );
    const completeAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit('auction:complete_pool_intro', resolve);
    });
    expect(completeAck.ok).toBe(true);
    const { auction: guestLive } = await guestLivePromise;
    expect(guestLive.introPhase).toBe('none');

    // Now host can place opening bid cleanly
    const liveBidAck = await new Promise<AuctionSocketAck>((resolve) => {
      hostSocket.emit(
        'auction:place_bid',
        { expectedAmount: guestLive.nextValidBid },
        resolve
      );
    });
    expect(liveBidAck.ok).toBe(true);
  });
});
