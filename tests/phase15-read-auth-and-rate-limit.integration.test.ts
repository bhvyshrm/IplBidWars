import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionSessions, participants } from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  leaveRoom,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import {
  checkSlidingWindowLimit,
  clearRateLimitBuckets,
  enforceRequestRateLimit,
  getClientIp,
  getRateLimitBucketCount,
  MAX_RATE_LIMIT_BUCKETS,
  setEnforceRateLimitsInTests,
} from '@/lib/api/rate-limit';
import { GET as getRoomRoute } from '@/app/api/rooms/[code]/route';
import { GET as getRoomAuctionRoute } from '@/app/api/rooms/[code]/auction/route';
import { GET as getSocketTokenRoute } from '@/app/api/rooms/[code]/socket-token/route';
import { POST as startAuctionRoute } from '@/app/api/rooms/[code]/start/route';
import { POST as enterSetRoute } from '@/app/api/rooms/[code]/auction/enter-set/route';
import { GET as getSetsRoute } from '@/app/api/sets/route';
import { GET as getSetDetailRoute } from '@/app/api/sets/[setCode]/route';
import { POST as storageUploadRoute } from '@/app/api/storage/upload/route';

describe('Phase 15 (IBW-009 & IBW-010) — Read-Endpoint Auth & Rate-Limit Hardening', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;
  let prevTrustProxyHops: string | undefined;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    cleanupDb = setup.cleanup;
    db = setup.db;
    prevTrustProxyHops = process.env.TRUST_PROXY_HOPS;
    clearRateLimitBuckets();
    setEnforceRateLimitsInTests(false);
  });

  afterEach(async () => {
    setEnforceRateLimitsInTests(false);
    clearRateLimitBuckets();
    if (prevTrustProxyHops === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = prevTrustProxyHops;
    }
    await cleanupDb();
  });

  async function setupStartedMultiplayerRoom() {
    const host = await createRoom({
      hostName: 'HostCaptain',
      roomName: 'Secret Champions Lobby',
      maxParticipants: 4,
      purse: 120,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest1 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestBidderOne',
      franchiseId: 'mi',
    });
    const guest2 = await joinRoom({
      code: host.room.code,
      displayName: 'GuestBidderTwo',
      franchiseId: 'csk',
    });

    for (const p of [host, guest1, guest2]) {
      await acknowledgeRules(host.room.id, p.participantId, true);
      await toggleReady(host.room.id, p.participantId, true);
    }

    await startAuction(host.room.id, host.participantId, {
      initialSetCode: 'A',
      requirePoolIntro: true,
    });

    return { host, guest1, guest2 };
  }

  describe('IBW-009 — Room-Scoped Read Endpoint Authentication', () => {
    it('protects GET /api/rooms/[code]/auction and never reconciles pool intro for unauthenticated or soft-left callers', async () => {
      const { host, guest1, guest2 } = await setupStartedMultiplayerRoom();

      // Force an expired countdown phase so any unguarded reconciliation would mutate DB
      await db
        .update(auctionSessions)
        .set({
          introPhase: 'countdown',
          introCountdownEndsAt: new Date(Date.now() - 5_000),
        })
        .where(eq(auctionSessions.roomId, host.room.id));

      // 1. Unauthenticated multiplayer read -> 401 UNAUTHORIZED
      const unauthRes = await getRoomAuctionRoute(
        new NextRequest(
          `http://localhost:3000/api/rooms/${host.room.code}/auction`
        ),
        { params: Promise.resolve({ code: host.room.code }) }
      );
      expect(unauthRes.status).toBe(401);
      const unauthBody = await unauthRes.json();
      expect(unauthBody.code).toBe('UNAUTHORIZED');
      expect(unauthBody.session).toBeUndefined();

      // 2. Soft-left participant (legacy unrotated token) -> 403 FORBIDDEN
      await db
        .update(participants)
        .set({ participantStatus: 'left', isOnline: false })
        .where(eq(participants.id, guest1.participantId));

      const softLeftCookie = `${getRoomCookieName(host.room.code)}=${guest1.sessionToken}`;
      const softLeftRes = await getRoomAuctionRoute(
        new NextRequest(
          `http://localhost:3000/api/rooms/${host.room.code}/auction`,
          { headers: { cookie: softLeftCookie } }
        ),
        { params: Promise.resolve({ code: host.room.code }) }
      );
      expect(softLeftRes.status).toBe(403);
      const softLeftBody = await softLeftRes.json();
      expect(softLeftBody.code).toBe('FORBIDDEN');
      expect(softLeftBody.session).toBeUndefined();

      // 3. Participant who left via leaveRoom() (rotated token) -> 401 UNAUTHORIZED
      await leaveRoom(host.room.id, guest2.participantId);
      const rotatedCookie = `${getRoomCookieName(host.room.code)}=${guest2.sessionToken}`;
      const rotatedRes = await getRoomAuctionRoute(
        new NextRequest(
          `http://localhost:3000/api/rooms/${host.room.code}/auction`,
          { headers: { cookie: rotatedCookie } }
        ),
        { params: Promise.resolve({ code: host.room.code }) }
      );
      expect(rotatedRes.status).toBe(401);
      expect((await rotatedRes.json()).code).toBe('UNAUTHORIZED');

      // Verify expired pool intro countdown was NOT mutated by rejected callers
      const [sessionBeforeAuth] = await db
        .select()
        .from(auctionSessions)
        .where(eq(auctionSessions.roomId, host.room.id));
      expect(sessionBeforeAuth.introPhase).toBe('countdown');

      // 4. Active authenticated participant -> 200 with full session (and reconciles expired countdown)
      const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
      const authRes = await getRoomAuctionRoute(
        new NextRequest(
          `http://localhost:3000/api/rooms/${host.room.code}/auction`,
          { headers: { cookie: hostCookie } }
        ),
        { params: Promise.resolve({ code: host.room.code }) }
      );
      expect(authRes.status).toBe(200);
      const authBody = await authRes.json();
      expect(authBody.initialized).toBe(true);
      expect(authBody.session.roomId).toBe(host.room.id);
      expect(authBody.session.introPhase).toBe('none');
    });

    it('keeps GET /api/sets and GET /api/sets/[setCode] public without roomCode, and enforces auth with roomCode', async () => {
      const { host, guest1 } = await setupStartedMultiplayerRoom();
      const otherRoom = await createRoom({
        hostName: 'OtherHost',
        roomName: 'Other Room',
        maxParticipants: 2,
        purse: 100,
        minSquad: 15,
        maxSquad: 25,
        timerSeconds: 20,
        bidIncrement: 0.1,
        franchiseId: 'kkr',
      });

      // 1. Public static catalog without roomCode (and whitespace-only roomCode) -> 200
      const publicListRes = await getSetsRoute(
        new NextRequest('http://localhost:3000/api/sets')
      );
      expect(publicListRes.status).toBe(200);
      const publicListBody = await publicListRes.json();
      expect(publicListBody.sets).toHaveLength(15);
      expect(publicListBody.roomStatus).toBeNull();

      const blankCodeRes = await getSetsRoute(
        new NextRequest('http://localhost:3000/api/sets?roomCode=%20%20')
      );
      expect(blankCodeRes.status).toBe(200);
      expect((await blankCodeRes.json()).roomStatus).toBeNull();

      const publicDetailRes = await getSetDetailRoute(
        new NextRequest('http://localhost:3000/api/sets/A'),
        { params: Promise.resolve({ setCode: 'A' }) }
      );
      expect(publicDetailRes.status).toBe(200);
      expect((await publicDetailRes.json()).roomStatus).toBeNull();

      // 2. With roomCode and no cookie -> 401 UNAUTHORIZED
      const unauthListRes = await getSetsRoute(
        new NextRequest(
          `http://localhost:3000/api/sets?roomCode=${host.room.code}`
        )
      );
      expect(unauthListRes.status).toBe(401);
      expect((await unauthListRes.json()).code).toBe('UNAUTHORIZED');

      const unauthDetailRes = await getSetDetailRoute(
        new NextRequest(
          `http://localhost:3000/api/sets/A?roomCode=${host.room.code}`
        ),
        { params: Promise.resolve({ setCode: 'A' }) }
      );
      expect(unauthDetailRes.status).toBe(401);
      expect((await unauthDetailRes.json()).code).toBe('UNAUTHORIZED');

      // 3. Cross-room cookie -> 401 UNAUTHORIZED
      const otherCookie = `${getRoomCookieName(otherRoom.room.code)}=${otherRoom.sessionToken}`;
      const crossRoomRes = await getSetsRoute(
        new NextRequest(
          `http://localhost:3000/api/sets?roomCode=${host.room.code}`,
          { headers: { cookie: otherCookie } }
        )
      );
      expect(crossRoomRes.status).toBe(401);
      expect((await crossRoomRes.json()).code).toBe('UNAUTHORIZED');

      // 4. Soft-left participant (legacy unrotated token) -> 403 FORBIDDEN
      await db
        .update(participants)
        .set({ participantStatus: 'left', isOnline: false })
        .where(eq(participants.id, guest1.participantId));
      const softLeftCookie = `${getRoomCookieName(host.room.code)}=${guest1.sessionToken}`;

      const leftListRes = await getSetsRoute(
        new NextRequest(
          `http://localhost:3000/api/sets?roomCode=${host.room.code}`,
          { headers: { cookie: softLeftCookie } }
        )
      );
      expect(leftListRes.status).toBe(403);
      expect((await leftListRes.json()).code).toBe('FORBIDDEN');

      const leftDetailRes = await getSetDetailRoute(
        new NextRequest(
          `http://localhost:3000/api/sets/A?roomCode=${host.room.code}`,
          { headers: { cookie: softLeftCookie } }
        ),
        { params: Promise.resolve({ setCode: 'A' }) }
      );
      expect(leftDetailRes.status).toBe(403);
      expect((await leftDetailRes.json()).code).toBe('FORBIDDEN');

      // 5. Active authenticated participant -> 200 with room-scoped auction progress
      const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
      const authListRes = await getSetsRoute(
        new NextRequest(
          `http://localhost:3000/api/sets?roomCode=${host.room.code}`,
          { headers: { cookie: hostCookie } }
        )
      );
      expect(authListRes.status).toBe(200);
      const authListBody = await authListRes.json();
      expect(authListBody.roomStatus).toBe('starting');
      expect(authListBody.sets).toHaveLength(15);

      const authDetailRes = await getSetDetailRoute(
        new NextRequest(
          `http://localhost:3000/api/sets/A?roomCode=${host.room.code}`,
          { headers: { cookie: hostCookie } }
        ),
        { params: Promise.resolve({ setCode: 'A' }) }
      );
      expect(authDetailRes.status).toBe(200);
      const authDetailBody = await authDetailRes.json();
      expect(authDetailBody.roomStatus).toBe('starting');
      expect(authDetailBody.players.length).toBeGreaterThan(0);
    });

    it('sanitizes unauthenticated GET /api/rooms/[code], blocks soft-left with 403, keeps solo 401, and returns full room to active members', async () => {
      const { host, guest1 } = await setupStartedMultiplayerRoom();
      const solo = await createSinglePlayerSession({
        playerName: 'SoloPrivate',
        franchiseId: 'mi',
        aiOpponentCount: 3,
        difficulty: 'medium',
        rulesAcknowledged: true,
      });

      // 1. Unauthenticated multiplayer room returns minimal sanitized preview (no leaks)
      const unauthRes = await getRoomRoute(
        new NextRequest(`http://localhost:3000/api/rooms/${host.room.code}`),
        { params: Promise.resolve({ code: host.room.code }) }
      );
      expect(unauthRes.status).toBe(200);
      const unauthBody = await unauthRes.json();
      expect(unauthBody).toEqual({
        room: {
          code: host.room.code,
          status: 'starting',
          gameMode: 'multiplayer',
          participantCount: 3,
          humanParticipantCount: 3,
          aiOpponentCount: 0,
          maxParticipants: 4,
          participants: [],
          requiresAuth: true,
        },
        requiresAuth: true,
        currentParticipantId: null,
        socketToken: null,
      });
      const serialized = JSON.stringify(unauthBody);
      expect(serialized).not.toContain('HostCaptain');
      expect(serialized).not.toContain('GuestBidderOne');
      expect(serialized).not.toContain('Secret Champions Lobby');
      expect(serialized).not.toContain(host.participantId);
      expect(serialized).not.toContain(host.room.id);
      expect(unauthBody.eligiblePlayerCount).toBeUndefined();

      // 2. Unauthenticated single-player room still returns 401 UNAUTHORIZED
      const unauthSoloRes = await getRoomRoute(
        new NextRequest(`http://localhost:3000/api/rooms/${solo.room.code}`),
        { params: Promise.resolve({ code: solo.room.code }) }
      );
      expect(unauthSoloRes.status).toBe(401);
      expect((await unauthSoloRes.json()).code).toBe('UNAUTHORIZED');

      // 3. Soft-left participant (legacy unrotated token) -> 403 FORBIDDEN
      await db
        .update(participants)
        .set({ participantStatus: 'left', isOnline: false })
        .where(eq(participants.id, guest1.participantId));
      const softLeftCookie = `${getRoomCookieName(host.room.code)}=${guest1.sessionToken}`;
      const softLeftRes = await getRoomRoute(
        new NextRequest(`http://localhost:3000/api/rooms/${host.room.code}`, {
          headers: { cookie: softLeftCookie },
        }),
        { params: Promise.resolve({ code: host.room.code }) }
      );
      expect(softLeftRes.status).toBe(403);
      const softLeftBody = await softLeftRes.json();
      expect(softLeftBody.code).toBe('FORBIDDEN');
      expect(softLeftBody.room).toBeUndefined();
      expect(softLeftBody.socketToken).toBeUndefined();

      // 4. Active authenticated participant -> 200 with full room + socketToken
      const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
      const authRes = await getRoomRoute(
        new NextRequest(`http://localhost:3000/api/rooms/${host.room.code}`, {
          headers: { cookie: hostCookie },
        }),
        { params: Promise.resolve({ code: host.room.code }) }
      );
      expect(authRes.status).toBe(200);
      const authBody = await authRes.json();
      expect(authBody.requiresAuth).toBeUndefined();
      expect(authBody.currentParticipantId).toBe(host.participantId);
      expect(typeof authBody.socketToken).toBe('string');
      expect(authBody.socketToken.length).toBeGreaterThan(20);
      expect(authBody.room.name).toBe('Secret Champions Lobby');
      expect(authBody.room.participants).toHaveLength(3);
      expect(typeof authBody.eligiblePlayerCount).toBe('number');
    });
  });

  describe('IBW-010 — IP Anti-Spoofing & Safe Bucket Eviction', () => {
    it('extracts rightmost trusted IP from x-forwarded-for, honors TRUST_PROXY_HOPS, and sanitizes crafted headers', () => {
      process.env.TRUST_PROXY_HOPS = '1';
      const spoofedReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': '9.9.9.9, 203.0.113.5',
        },
      });
      expect(getClientIp(spoofedReq)).toBe('203.0.113.5');

      // Changing leftmost forged IP cannot bypass IP rate limiting
      setEnforceRateLimitsInTests(true);
      enforceRequestRateLimit(spoofedReq, 'spoof-test', 2, 60_000);
      const spoofedReq2 = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': '8.8.8.8, 203.0.113.5',
        },
      });
      enforceRequestRateLimit(spoofedReq2, 'spoof-test', 2, 60_000);
      const spoofedReq3 = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': '1.2.3.4, 203.0.113.5',
        },
      });
      expect(() =>
        enforceRequestRateLimit(spoofedReq3, 'spoof-test', 2, 60_000)
      ).toThrowError(expect.objectContaining({ code: 'RATE_LIMITED', status: 429 }));

      // TRUST_PROXY_HOPS=2 selects 2nd hop from the right
      process.env.TRUST_PROXY_HOPS = '2';
      const multiHopReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': '9.9.9.9, 198.51.100.7, 203.0.113.5',
        },
      });
      expect(getClientIp(multiHopReq)).toBe('198.51.100.7');

      // TRUST_PROXY_HOPS=0 ignores proxy forwarding headers completely
      process.env.TRUST_PROXY_HOPS = '0';
      const directReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': '203.0.113.5',
          'cf-connecting-ip': '198.51.100.8',
          'x-vercel-forwarded-for': '198.51.100.9',
          'x-real-ip': '198.51.100.10',
        },
      });
      expect(getClientIp(directReq)).toBe('127.0.0.1');

      // Oversized & malformed header values are rejected safely as 'unknown'
      process.env.TRUST_PROXY_HOPS = '1';
      const oversizedReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': `${'9'.repeat(200)}`,
        },
      });
      expect(getClientIp(oversizedReq)).toBe('unknown');

      const garbageReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': 'not-an-ip; DROP TABLE rooms;--',
          'x-real-ip': '203.0.113.55',
        },
      });
      expect(getClientIp(garbageReq)).toBe('unknown');

      // Bracketed IPv6 and IPv4:port normalize cleanly
      const ipv6Req = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': '9.9.9.9, [2001:DB8::1]:443',
        },
      });
      expect(getClientIp(ipv6Req)).toBe('2001:db8::1');

      const ipv4PortReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: {
          'x-forwarded-for': '203.0.113.99:54321',
        },
      });
      expect(getClientIp(ipv4PortReq)).toBe('203.0.113.99');

      // Fallback headers when x-forwarded-for is absent
      const cfReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: { 'cf-connecting-ip': '198.51.100.42' },
      });
      expect(getClientIp(cfReq)).toBe('198.51.100.42');

      const vercelReq = new NextRequest('http://localhost:3000/api/rooms', {
        headers: { 'x-vercel-forwarded-for': '9.9.9.9, 198.51.100.43' },
      });
      expect(getClientIp(vercelReq)).toBe('198.51.100.43');
    });

    it('evicts expired/oldest buckets past MAX_RATE_LIMIT_BUCKETS without clearing active blocked keys and returns accurate retryAfterMs', () => {
      const baseNow = 2_000_000;
      const windowMs = 60_000;

      // 1. Seed one expired bucket so pruning has expired entries to clear
      expect(
        checkSlidingWindowLimit({
          key: 'expired-key',
          limit: 2,
          windowMs,
          nowMs: baseNow - 70_000,
        }).allowed
      ).toBe(true);

      // 2. Exhaust hot/victim key and trigger blocked state
      expect(
        checkSlidingWindowLimit({
          key: 'victim-blocked',
          limit: 2,
          windowMs,
          nowMs: baseNow,
        }).allowed
      ).toBe(true);
      expect(
        checkSlidingWindowLimit({
          key: 'victim-blocked',
          limit: 2,
          windowMs,
          nowMs: baseNow + 1_000,
        }).allowed
      ).toBe(true);

      const blockedRes = checkSlidingWindowLimit({
        key: 'victim-blocked',
        limit: 2,
        windowMs,
        nowMs: baseNow + 5_000,
      });
      expect(blockedRes.allowed).toBe(false);
      expect(blockedRes.remaining).toBe(0);
      expect(blockedRes.retryAfterMs).toBe(55_000);
      expect(blockedRes.retryAfterSeconds).toBe(55);

      // Minimum retryAfterMs clamp of 1000ms when oldest timestamp is < 1s from expiring
      const almostExpiredRes = checkSlidingWindowLimit({
        key: 'victim-min-retry',
        limit: 1,
        windowMs: 2_000,
        nowMs: baseNow,
      });
      expect(almostExpiredRes.allowed).toBe(true);
      const minRetryBlocked = checkSlidingWindowLimit({
        key: 'victim-min-retry',
        limit: 1,
        windowMs: 2_000,
        nowMs: baseNow + 1_750,
      });
      expect(minRetryBlocked.allowed).toBe(false);
      expect(minRetryBlocked.retryAfterMs).toBe(1_000);
      expect(minRetryBlocked.retryAfterSeconds).toBe(1);

      // 3. Spray past MAX_RATE_LIMIT_BUCKETS (5,000+) with distinct unblocked keys
      for (let i = 0; i < MAX_RATE_LIMIT_BUCKETS + 50; i++) {
        checkSlidingWindowLimit({
          key: `spray:${i}`,
          limit: 5,
          windowMs,
          nowMs: baseNow + 5_000,
        });
      }

      // Map remains strictly bounded (never grows unbounded and never cleared to 0)
      expect(getRateLimitBucketCount()).toBe(MAX_RATE_LIMIT_BUCKETS);

      // Blocked victim key MUST still be blocked (no buckets.clear() wipe!)
      const stillBlocked = checkSlidingWindowLimit({
        key: 'victim-blocked',
        limit: 2,
        windowMs,
        nowMs: baseNow + 6_000,
      });
      expect(stillBlocked.allowed).toBe(false);
      expect(stillBlocked.retryAfterMs).toBe(54_000);
    });

    it('enforces route-level 429 RATE_LIMITED with Retry-After header on newly protected REST routes', async () => {
      const { host } = await setupStartedMultiplayerRoom();
      const hostCookie = `${getRoomCookieName(host.room.code)}=${host.sessionToken}`;
      const clientIp = '203.0.113.77';

      setEnforceRateLimitsInTests(true);

      // Helper to drain and assert 429 + Retry-After header
      async function expectEventuallyRateLimited(
        attempts: number,
        callRoute: () => Promise<Response>
      ) {
        let lastRes: Response | null = null;
        for (let i = 0; i < attempts; i++) {
          const res = await callRoute();
          lastRes = res;
          if (res.status === 429) {
            const body = await res.json();
            expect(body.code).toBe('RATE_LIMITED');
            const retryAfter = res.headers.get('retry-after');
            expect(retryAfter).toBeTruthy();
            expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);
            return;
          }
        }
        throw new Error(
          `Expected 429 within ${attempts} calls, last status=${lastRes?.status}`
        );
      }

      // 1. GET /api/rooms/[code]/socket-token (20/min)
      await expectEventuallyRateLimited(21, () =>
        getSocketTokenRoute(
          new NextRequest(
            `http://localhost:3000/api/rooms/${host.room.code}/socket-token`,
            {
              headers: {
                cookie: hostCookie,
                'x-forwarded-for': clientIp,
              },
            }
          ),
          { params: Promise.resolve({ code: host.room.code }) }
        )
      );

      // 2. POST /api/rooms/[code]/auction/enter-set (20/min participant, 30/min IP)
      await expectEventuallyRateLimited(21, () =>
        enterSetRoute(
          new NextRequest(
            `http://localhost:3000/api/rooms/${host.room.code}/auction/enter-set`,
            {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                cookie: hostCookie,
                'x-forwarded-for': clientIp,
              },
              body: JSON.stringify({ setCode: 'B' }),
            }
          ),
          { params: Promise.resolve({ code: host.room.code }) }
        )
      );

      // 3. POST /api/rooms/[code]/start (10/min participant, 20/min IP)
      await expectEventuallyRateLimited(11, () =>
        startAuctionRoute(
          new NextRequest(
            `http://localhost:3000/api/rooms/${host.room.code}/start`,
            {
              method: 'POST',
              headers: {
                cookie: hostCookie,
                'x-forwarded-for': clientIp,
              },
            }
          ),
          { params: Promise.resolve({ code: host.room.code }) }
        )
      );

      // 4. GET /api/rooms/[code]/auction (300/min IP, 90/min per participant for 1s HTTP Live Sync)
      await expectEventuallyRateLimited(91, () =>
        getRoomAuctionRoute(
          new NextRequest(
            `http://localhost:3000/api/rooms/${host.room.code}/auction`,
            {
              headers: {
                cookie: hostCookie,
                'x-forwarded-for': clientIp,
              },
            }
          ),
          { params: Promise.resolve({ code: host.room.code }) }
        )
      );

      // 5. GET /api/sets?roomCode=... (60/min IP)
      await expectEventuallyRateLimited(61, () =>
        getSetsRoute(
          new NextRequest(
            `http://localhost:3000/api/sets?roomCode=${host.room.code}`,
            {
              headers: {
                'x-forwarded-for': clientIp,
              },
            }
          )
        )
      );

      // 6. POST /api/storage/upload (10/min IP)
      await expectEventuallyRateLimited(11, () =>
        storageUploadRoute(
          new NextRequest('http://localhost:3000/api/storage/upload', {
            method: 'POST',
            headers: {
              'x-forwarded-for': clientIp,
            },
          })
        )
      );
    });
  });
});
