import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { count } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import { getDb, setTestDatabase, type AppDatabase } from '@/db';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { players } from '@/db/schema';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import {
  calculateNextValidBid,
  INITIAL_PURSE_CRORES,
  INITIAL_PURSE_INR,
} from '@/lib/auction-rules';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  createSinglePlayerSession,
  getSinglePlayerSessionState,
  selectAiFranchises,
} from '@/lib/services/single-player-service';
import { createRoom, joinRoom, RoomServiceError } from '@/lib/services/room-service';
import { POST as createSpSessionRoute } from '@/app/api/single-player/sessions/route';
import { GET as getSpSessionRoute } from '@/app/api/single-player/[code]/route';
import { POST as spBidRoute } from '@/app/api/single-player/[code]/bid/route';
import { POST as spPassRoute } from '@/app/api/single-player/[code]/pass/route';
import { POST as spResolveRoute } from '@/app/api/single-player/[code]/resolve/route';
import { POST as spNextRoute } from '@/app/api/single-player/[code]/next/route';
import { POST as spReauctionRoute } from '@/app/api/single-player/[code]/reauction/route';
import { POST as spPauseRoute } from '@/app/api/single-player/[code]/pause/route';
import { POST as spEnterSetRoute } from '@/app/api/single-player/[code]/enter-set/route';
import { POST as spAiTickRoute } from '@/app/api/single-player/[code]/ai-tick/route';
import { handleApiError } from '@/lib/api/route-helpers';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';

describe('Single-Player Mode Phase 1 Foundation Integration', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    db = setup.db;
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  it('supports all 10 human franchise selections and never assigns human franchise to AI', async () => {
    for (const franchise of FRANCHISE_CATALOG) {
      const created = await createSinglePlayerSession({
        playerName: 'SoloManager',
        franchiseId: franchise.id,
        aiOpponentCount: 3,
        difficulty: 'medium',
        rulesAcknowledged: true,
      });

      expect(created.room.gameMode).toBe('single_player');
      expect(created.room.aiDifficulty).toBe('medium');
      expect(created.room.aiOpponentCount).toBe(3);
      expect(created.session.humanFranchiseId).toBe(franchise.id);
      expect(created.session.humanParticipantId).toBe(created.participantId);
      expect(created.session.franchises).toHaveLength(4);

      const humanFranchises = created.session.franchises.filter((f) => !f.isAi);
      const aiFranchises = created.session.franchises.filter((f) => f.isAi);

      expect(humanFranchises).toHaveLength(1);
      expect(humanFranchises[0].franchiseId).toBe(franchise.id);
      expect(aiFranchises).toHaveLength(3);
      expect(aiFranchises.some((f) => f.franchiseId === franchise.id)).toBe(false);
      expect(new Set(aiFranchises.map((f) => f.franchiseId)).size).toBe(3);
    }
  });

  it('supports AI opponent counts 1, 3, 5, and 9 with unique AI identities and ₹100 Cr purses', async () => {
    const counts = [1, 3, 5, 9] as const;
    const difficulties = ['easy', 'medium', 'hard', 'hard'] as const;

    for (let i = 0; i < counts.length; i++) {
      const aiCount = counts[i];
      const diff = difficulties[i];

      const created = await createSinglePlayerSession({
        playerName: 'CSK Bot', // intentionally collide with default AI name pattern to verify collision handling
        franchiseId: 'mi',
        aiOpponentCount: aiCount,
        difficulty: diff,
        rulesAcknowledged: true,
      });

      expect(created.room.participants).toHaveLength(1 + aiCount);
      expect(created.session.franchises).toHaveLength(1 + aiCount);
      expect(created.session.initialPurse).toBe(INITIAL_PURSE_CRORES);
      expect(created.session.initialPurseInr).toBe(INITIAL_PURSE_INR);
      expect(created.session.aiDifficulty).toBe(diff);
      expect(created.session.createdAt).toBeTruthy();

      const aiFranchises = created.session.franchises.filter((f) => f.isAi);
      expect(aiFranchises).toHaveLength(aiCount);

      const aiIds = new Set(aiFranchises.map((f) => f.aiIdentifier));
      expect(aiIds.size).toBe(aiCount);

      for (const f of created.session.franchises) {
        expect(f.initialPurse).toBe(100);
        expect(f.initialPurseInr).toBe(1_000_000_000);
        expect(f.remainingPurse).toBe(100);
        expect(f.remainingPurseInr).toBe(1_000_000_000);
        expect(f.spentInr).toBe(0);
        expect(f.playersPurchased).toBe(0);
        expect(f.remainingSquadSlots).toBe(25);
        expect(f.participantStatus).toBe('active');
        if (f.isAi) {
          expect(f.aiDifficulty).toBe(diff);
          expect(f.aiIdentifier).toMatch(/^ai-\d+-[a-z]+$/);
        } else {
          expect(f.franchiseId).toBe('mi');
          expect(f.aiIdentifier).toBeNull();
        }
      }
    }
  });

  it('rejects invalid single-player setup inputs via API validation', async () => {
    const invalidCountReq = new NextRequest(
      'http://localhost:3000/api/single-player/sessions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'Captain',
          franchiseId: 'csk',
          aiOpponentCount: 4, // invalid: only 1, 3, 5, 9 allowed
          difficulty: 'medium',
          rulesAcknowledged: true,
        }),
      }
    );
    const badCountRes = await createSpSessionRoute(invalidCountReq);
    expect(badCountRes.status).toBe(400);

    const noAckReq = new NextRequest(
      'http://localhost:3000/api/single-player/sessions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'Captain',
          franchiseId: 'csk',
          aiOpponentCount: 3,
          difficulty: 'easy',
          rulesAcknowledged: false,
        }),
      }
    );
    const noAckRes = await createSpSessionRoute(noAckReq);
    expect(noAckRes.status).toBe(400);

    expect(() => selectAiFranchises('invalid-team', 3)).toThrow(RoomServiceError);
  });

  it('reuses master player catalog without duplicating player rows across AI or sessions', async () => {
    const [beforeCount] = await db.select({ total: count() }).from(players);

    const s1 = await createSinglePlayerSession({
      playerName: 'PlayerOne',
      franchiseId: 'rcb',
      aiOpponentCount: 9,
      difficulty: 'hard',
      rulesAcknowledged: true,
    });
    const s2 = await createSinglePlayerSession({
      playerName: 'PlayerTwo',
      franchiseId: 'kkr',
      aiOpponentCount: 5,
      difficulty: 'easy',
      rulesAcknowledged: true,
    });

    const [afterCount] = await db.select({ total: count() }).from(players);
    expect(afterCount.total).toBe(beforeCount.total);
    expect(s1.session.totalPlayers).toBe(beforeCount.total);
    expect(s2.session.totalPlayers).toBe(beforeCount.total);
    expect(s1.session.id).not.toBe(s2.session.id);
    expect(s1.room.code).not.toBe(s2.room.code);
  });

  it('persists bids, sold/unsold outcomes, Set O, pause state, and isolates separate sessions on reload', async () => {
    // Create Session A via API
    const createReqA = new NextRequest(
      'http://localhost:3000/api/single-player/sessions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'CaptainA',
          franchiseId: 'csk',
          aiOpponentCount: 3,
          difficulty: 'hard',
          rulesAcknowledged: true,
          initialSetCode: 'A',
        }),
      }
    );
    const createResA = await createSpSessionRoute(createReqA);
    expect(createResA.status).toBe(201);
    const bodyA = await createResA.json();
    const codeA: string = bodyA.room.code;
    const cookieA = createResA.cookies.get(getRoomCookieName(codeA));
    expect(cookieA?.httpOnly).toBe(true);
    const cookieHeaderA = `${getRoomCookieName(codeA)}=${cookieA!.value}`;

    // Create Session B via API (completely separate session)
    const createReqB = new NextRequest(
      'http://localhost:3000/api/single-player/sessions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'CaptainB',
          franchiseId: 'csk',
          aiOpponentCount: 1,
          difficulty: 'easy',
          rulesAcknowledged: true,
          initialSetCode: 'B',
        }),
      }
    );
    const createResB = await createSpSessionRoute(createReqB);
    expect(createResB.status).toBe(201);
    const bodyB = await createResB.json();
    const codeB: string = bodyB.room.code;
    const cookieB = createResB.cookies.get(getRoomCookieName(codeB));
    const cookieHeaderB = `${getRoomCookieName(codeB)}=${cookieB!.value}`;

    // Human bids on Lot 1 in Session A
    const firstPlayerA = bodyA.session.currentPlayer;
    expect(firstPlayerA).toBeTruthy();
    const expectedOpenBid = calculateNextValidBid(null, firstPlayerA.basePrice);

    const bidResA = await spBidRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeaderA,
        },
        body: JSON.stringify({ expectedAmount: expectedOpenBid }),
      }),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(bidResA.status).toBe(200);
    const bidJsonA = await bidResA.json();
    expect(bidJsonA.auction.currentBid).toBe(expectedOpenBid);
    expect(bidJsonA.auction.leadingFranchiseId).toBe('csk');

    // Refresh / Reopen Session A: state persists!
    const reloadResA = await getSpSessionRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}`, {
        method: 'GET',
        headers: { Cookie: cookieHeaderA },
      }),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(reloadResA.status).toBe(200);
    const reloadJsonA = await reloadResA.json();
    expect(reloadJsonA.currentParticipantId).toBe(bodyA.currentParticipantId);
    expect(reloadJsonA.auction.currentBid).toBe(expectedOpenBid);
    expect(reloadJsonA.auction.leadingFranchiseId).toBe('csk');
    expect(reloadJsonA.auction.currentPlayerId).toBe(firstPlayerA.playerId);

    // Resolve Lot 1 as SOLD in Session A
    const resolveSoldResA = await spResolveRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}/resolve`, {
        method: 'POST',
        headers: { Cookie: cookieHeaderA },
      }),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(resolveSoldResA.status).toBe(200);
    const soldJsonA = await resolveSoldResA.json();
    expect(soldJsonA.resolvedOutcome.type).toBe('SOLD');

    const cskAfterSaleA = soldJsonA.session.franchises.find(
      (f: { franchiseId: string }) => f.franchiseId === 'csk'
    );
    expect(cskAfterSaleA.remainingPurse).toBe(
      Number((100 - expectedOpenBid).toFixed(2))
    );
    expect(cskAfterSaleA.playersPurchased).toBe(1);
    // AI purses remain untouched at ₹100 Cr
    for (const f of soldJsonA.session.franchises.filter(
      (x: { isAi: boolean }) => x.isAi
    )) {
      expect(f.remainingPurse).toBe(100);
      expect(f.spentInr).toBe(0);
      expect(f.playersPurchased).toBe(0);
    }

    // Session B must remain completely isolated (CSK purse still ₹100 Cr, Set B active)
    const reloadResB = await getSpSessionRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeB}`, {
        method: 'GET',
        headers: { Cookie: cookieHeaderB },
      }),
      { params: Promise.resolve({ code: codeB }) }
    );
    const reloadJsonB = await reloadResB.json();
    const cskInB = reloadJsonB.session.franchises.find(
      (f: { franchiseId: string }) => f.franchiseId === 'csk'
    );
    expect(cskInB.remainingPurse).toBe(100);
    expect(cskInB.playersPurchased).toBe(0);
    expect(reloadJsonB.session.currentSetCode).toBe('B');

    // Advance to Lot 2 in Session A, pass, and resolve as UNSOLD
    const nextResA = await spNextRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}/next`, {
        method: 'POST',
        headers: { Cookie: cookieHeaderA },
      }),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(nextResA.status).toBe(200);

    const passResA = await spPassRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}/pass`, {
        method: 'POST',
        headers: { Cookie: cookieHeaderA },
      }),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(passResA.status).toBe(200);
    const passJsonA = await passResA.json();
    expect(passJsonA.auction.passedFranchiseIds).toContain('csk');

    const resolveUnsoldResA = await spResolveRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}/resolve`, {
        method: 'POST',
        headers: { Cookie: cookieHeaderA },
      }),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(resolveUnsoldResA.status).toBe(200);
    const unsoldJsonA = await resolveUnsoldResA.json();
    expect(unsoldJsonA.resolvedOutcome.type).toBe('UNSOLD');

    // Reauction the unsold player, then pause & resume
    const reauctionResA = await spReauctionRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${codeA}/reauction`,
        {
          method: 'POST',
          headers: { Cookie: cookieHeaderA },
        }
      ),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(reauctionResA.status).toBe(200);

    const pauseResA = await spPauseRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}/pause`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeaderA,
        },
        body: JSON.stringify({ paused: true }),
      }),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(pauseResA.status).toBe(200);
    expect((await pauseResA.json()).auction.status).toBe('PAUSED');

    // Verify paused state survives page refresh
    const afterPauseReload = await getSinglePlayerSessionState(
      codeA,
      cookieA!.value
    );
    expect(afterPauseReload.session.status).toBe('paused');

    // Resume and switch to Set P
    await spPauseRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${codeA}/pause`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeaderA,
        },
        body: JSON.stringify({ paused: false }),
      }),
      { params: Promise.resolve({ code: codeA }) }
    );

    const enterSetRes = await spEnterSetRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${codeA}/enter-set`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieHeaderA,
          },
          body: JSON.stringify({ setCode: 'P' }),
        }
      ),
      { params: Promise.resolve({ code: codeA }) }
    );
    expect(enterSetRes.status).toBe(200);
    expect((await enterSetRes.json()).session.currentSetCode).toBe('P');
  });

  it('keeps multiplayer rooms working and blocks multiplayer joins to single-player sessions', async () => {
    const sp = await createSinglePlayerSession({
      playerName: 'SoloHost',
      franchiseId: 'srh',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });

    await expect(
      joinRoom({ code: sp.room.code, displayName: 'Intruder' })
    ).rejects.toThrow(RoomServiceError);

    const mp = await createRoom({
      hostName: 'FriendHost',
      roomName: 'Friends Night',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    expect(mp.room.gameMode).toBe('multiplayer');
    const joined = await joinRoom({
      code: mp.room.code,
      displayName: 'FriendGuest',
      franchiseId: 'mi',
    });
    expect(joined.room.participants).toHaveLength(2);
    expect(joined.room.participants.every((p) => !p.isAi)).toBe(true);
  });

  it('creates and reloads single-player sessions in production mode without SESSION_SECRET and respects HTTP/HTTPS cookie security', async () => {
    const prevNodeEnv = process.env.NODE_ENV;
    const prevSecret = process.env.SESSION_SECRET;
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;

    try {
      const httpReq = new NextRequest(
        'http://localhost:3000/api/single-player/sessions',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerName: 'ProdUser',
            franchiseId: 'rcb',
            aiOpponentCount: 9,
            difficulty: 'hard',
            rulesAcknowledged: true,
          }),
        }
      );
      const httpRes = await createSpSessionRoute(httpReq);
      expect(httpRes.status).toBe(201);
      const httpJson = await httpRes.json();
      expect(httpJson.room.participants).toHaveLength(10);
      expect(httpJson.session.franchises).toHaveLength(10);

      const httpCookie = httpRes.cookies.get(getRoomCookieName(httpJson.room.code));
      expect(httpCookie?.httpOnly).toBe(true);
      expect(httpCookie?.secure).toBe(false);

      const reloadRes = await getSpSessionRoute(
        new NextRequest(
          `http://localhost:3000/api/single-player/${httpJson.room.code}`,
          {
            method: 'GET',
            headers: {
              Cookie: `${getRoomCookieName(httpJson.room.code)}=${httpCookie!.value}`,
            },
          }
        ),
        { params: Promise.resolve({ code: httpJson.room.code }) }
      );
      expect(reloadRes.status).toBe(200);

      const httpsReq = new NextRequest(
        'https://iplbidwars.example.com/api/single-player/sessions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-forwarded-proto': 'https',
          },
          body: JSON.stringify({
            playerName: 'HttpsUser',
            franchiseId: 'mi',
            aiOpponentCount: 1,
            difficulty: 'easy',
            rulesAcknowledged: true,
          }),
        }
      );
      const httpsRes = await createSpSessionRoute(httpsReq);
      expect(httpsRes.status).toBe(201);
      const httpsJson = await httpsRes.json();
      const httpsCookie = httpsRes.cookies.get(
        getRoomCookieName(httpsJson.room.code)
      );
      expect(httpsCookie?.secure).toBe(true);
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
      if (prevSecret !== undefined) {
        process.env.SESSION_SECRET = prevSecret;
      } else {
        delete process.env.SESSION_SECRET;
      }
    }
  });

  it('returns understandable API errors for missing DATABASE_URL, Neon WebSocket errors, and unmigrated schemas', async () => {
    const missingUrlRes = handleApiError(
      new Error(
        'DATABASE_URL environment variable is not set. Configure your Neon PostgreSQL connection string.'
      )
    );
    expect(missingUrlRes.status).toBe(503);
    const missingUrlJson = await missingUrlRes.json();
    expect(missingUrlJson.code).toBe('DB_NOT_CONFIGURED');
    expect(missingUrlJson.error).toContain('DATABASE_URL');

    const wsErrRes = handleApiError({ type: 'error', message: '' });
    expect(wsErrRes.status).toBe(503);
    const wsErrJson = await wsErrRes.json();
    expect(wsErrJson.code).toBe('DB_CONNECTION_FAILED');

    const schemaErrRes = handleApiError({
      message: 'Failed query: insert into "rooms" ...',
      cause: {
        code: '42703',
        table: 'auction_sessions',
        column: 'state_version',
        message: 'column "state_version" of relation "auction_sessions" does not exist',
      },
    });
    expect(schemaErrRes.status).toBe(500);
    const schemaErrJson = await schemaErrRes.json();
    expect(schemaErrJson.code).toBe('DB_SCHEMA_OUTDATED');
  });

  it('executes live AI bidding against human bids across 1, 3, 5, and 9 AI opponents via routes', async () => {
    for (const aiCount of [1, 3, 5, 9] as const) {
      const createRes = await createSpSessionRoute(
        new NextRequest('http://localhost:3000/api/single-player/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerName: `Boss${aiCount}`,
            franchiseId: 'kkr',
            aiOpponentCount: aiCount,
            difficulty: 'medium',
            rulesAcknowledged: true,
            initialSetCode: 'A',
          }),
        })
      );
      expect(createRes.status).toBe(201);
      const created = await createRes.json();
      const code: string = created.room.code;
      const cookie = createRes.cookies.get(getRoomCookieName(code));
      const cookieHeader = `${getRoomCookieName(code)}=${cookie!.value}`;

      expect(created.auction.status).toBe('ACTIVE');
      expect(created.auction.franchises).toHaveLength(1 + aiCount);
      expect(created.auction.nextAiActionAt).toBeTruthy();

      // Human places opening bid
      const openBid = created.auction.nextValidBid as number;
      const bidRes = await spBidRoute(
        new NextRequest(`http://localhost:3000/api/single-player/${code}/bid`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieHeader,
          },
          body: JSON.stringify({ expectedAmount: openBid }),
        }),
        { params: Promise.resolve({ code }) }
      );
      expect(bidRes.status).toBe(200);

      // AI tick route handles early timing cleanly and deterministic AI turn executes
      const earlyTickRes = await spAiTickRoute(
        new NextRequest(
          `http://localhost:3000/api/single-player/${code}/ai-tick`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Cookie: cookieHeader,
            },
            body: JSON.stringify({}),
          }
        ),
        { params: Promise.resolve({ code }) }
      );
      expect(earlyTickRes.status).toBe(200);

      const aiOutcome = await processPendingAiTurnInSession(created.room.id, {
        forceImmediate: true,
      });
      expect(aiOutcome.ok).toBe(true);
      if (aiOutcome.ok) {
        expect(['AI_BID', 'AI_PASS', 'LOT_RESOLVED']).toContain(
          aiOutcome.reason
        );
      }
    }
  });

  it('includes serverNow for clock-skew-safe timer calculation and rejects unauthorized/cross-mode single-player loads cleanly', async () => {
    const createRes = await createSpSessionRoute(
      new NextRequest('http://localhost:3000/api/single-player/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'ClockCheck',
          franchiseId: 'gt',
          aiOpponentCount: 3,
          difficulty: 'medium',
          rulesAcknowledged: true,
          initialSetCode: 'A',
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const code: string = created.room.code;

    expect(created.redirectUrl).toBe(`/single-player/${code}`);
    expect(created.session.serverNow).toBeTruthy();
    expect(created.auction.serverNow).toBeTruthy();
    expect(created.auction.remainingSeconds).toBeGreaterThan(0);
    expect(created.auction.remainingSeconds).toBeLessThanOrEqual(
      created.auction.timerDuration
    );

    // Even if client local clock is skewed +30s ahead, serverNow keeps remainingSeconds accurate
    const expectedTimerSec = created.session.auctionTimerDuration;
    const skewedSnapshot = mapSessionToAuctionStateSnapshot({
      ...created.session,
      serverNow: created.session.startedAt,
      timerExpiresAt: new Date(
        Date.parse(created.session.startedAt) + expectedTimerSec * 1000
      ).toISOString(),
    });
    expect(skewedSnapshot.remainingSeconds).toBe(expectedTimerSec);

    // Missing cookie -> 401 UNAUTHORIZED (never crashes or returns fake session)
    const unauthRes = await getSpSessionRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${code}`, {
        method: 'GET',
      }),
      { params: Promise.resolve({ code }) }
    );
    expect(unauthRes.status).toBe(401);
    const unauthJson = await unauthRes.json();
    expect(unauthJson.code).toBe('UNAUTHORIZED');

    // Multiplayer room code on single-player endpoint -> 400 NOT_SINGLE_PLAYER_SESSION
    const mp = await createRoom({
      hostName: 'MpHost',
      roomName: 'MP Check',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'mi',
    });
    const wrongModeRes = await getSpSessionRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${mp.room.code}`,
        { method: 'GET' }
      ),
      { params: Promise.resolve({ code: mp.room.code }) }
    );
    expect(wrongModeRes.status).toBe(400);
    const wrongModeJson = await wrongModeRes.json();
    expect(wrongModeJson.code).toBe('NOT_SINGLE_PLAYER_SESSION');

    // Missing DATABASE_URL returns 503 DB_NOT_CONFIGURED through route error handler
    const prevDbUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    setTestDatabase(null);
    try {
      expect(() => getDb()).toThrow(/DATABASE_URL/i);
      const res503 = await createSpSessionRoute(
        new NextRequest('http://localhost:3000/api/single-player/sessions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            playerName: 'NoDb',
            franchiseId: 'csk',
            aiOpponentCount: 3,
            difficulty: 'medium',
            rulesAcknowledged: true,
          }),
        })
      );
      expect(res503.status).toBe(503);
      const json503 = await res503.json();
      expect(json503.code).toBe('DB_NOT_CONFIGURED');
    } finally {
      setTestDatabase(db);
      if (prevDbUrl !== undefined) {
        process.env.DATABASE_URL = prevDbUrl;
      }
    }
  });
});
