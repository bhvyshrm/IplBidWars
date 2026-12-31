import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { POST as adminLoginRoute } from '@/app/api/admin/session/route';
import {
  GET as getObjectRoute,
  DELETE as deleteObjectRoute,
} from '@/app/api/storage/objects/route';
import { ADMIN_SESSION_COOKIE_NAME } from '@/lib/auth/admin-auth';
import {
  clearRateLimitBuckets,
  setEnforceRateLimitsInTests,
} from '@/lib/api/rate-limit';
import {
  setTestStorageBackend,
  type StorageBackend,
} from '@/lib/storage/neon-storage';
import {
  deriveAuctionResultsSummary,
  deriveFranchiseSquadSummary,
} from '@/lib/session-summary';
import type {
  PublicAuctionSessionSnapshot,
  SerializedAuctionFranchiseState,
  SerializedAuctionPlayer,
} from '@/lib/services/auction-service';
import { setupTestDatabase } from './helpers/test-db';

function makeMockFranchise(
  overrides: Partial<SerializedAuctionFranchiseState> & {
    franchiseId: string;
    name: string;
    shortName: string;
  }
): SerializedAuctionFranchiseState {
  return {
    id: `fs-${overrides.franchiseId}`,
    auctionSessionId: 'session-1',
    participantId: `p-${overrides.franchiseId}`,
    managerName: `Manager ${overrides.shortName}`,
    isOnline: true,
    isAi: false,
    aiIdentifier: null,
    aiDifficulty: null,
    participantStatus: 'active',
    initialPurse: 120,
    initialPurseInr: 1_200_000_000,
    remainingPurse: 120,
    remainingPurseInr: 1_200_000_000,
    spentInr: 0,
    playersPurchased: 0,
    remainingSquadSlots: 25,
    city: 'City',
    motto: 'Play Bold',
    homeGround: 'Stadium',
    primaryColor: '#112233',
    secondaryColor: '#445566',
    textColor: '#FFFFFF',
    secondaryTextColor: '#FFFFFF',
    accentColor: '#CCFF00',
    ...overrides,
  };
}

function makeMockPlayer(
  overrides: Partial<SerializedAuctionPlayer> & {
    playerId: string;
    fullName: string;
    sequenceNumber: number;
  }
): SerializedAuctionPlayer {
  return {
    auctionPlayerId: `ap-${overrides.playerId}`,
    auctionSessionId: 'session-1',
    playerCode: `IPL-A-${String(overrides.sequenceNumber).padStart(3, '0')}`,
    setCode: 'A',
    setCategory: 'Indian Batters',
    playerTier: 'Indian',
    basePrice: 2,
    basePriceInr: 20_000_000,
    priceTier: 'Premium Tier (₹2 Cr)',
    pricingReason: 'Test fixture',
    status: 'upcoming',
    finalSellingPrice: null,
    finalSellingPriceInr: null,
    winningFranchiseId: null,
    nationality: 'India',
    isOverseas: false,
    age: 28,
    primaryRole: 'Batter',
    battingStyle: 'Right-hand bat',
    bowlingStyle: null,
    cappedStatus: 'Capped',
    isCapped: true,
    avatarId: 'av-1',
    avatarConfig: null,
    previousFranchise: null,
    profileImageUrl: null,
    stats: null,
    auctionTier: 'REGULAR',
    playerRating: 85,
    reputationScore: 80,
    battingImpact: 85,
    bowlingImpact: 20,
    allRoundValue: 40,
    consistencyScore: 80,
    roleScarcity: 50,
    expectedAuctionValue: 10,
    minimumCompetitiveValue: 6,
    maximumCompetitiveValue: 14,
    ...overrides,
  };
}

function makeMockSession(
  overrides: Partial<PublicAuctionSessionSnapshot>
): PublicAuctionSessionSnapshot {
  return {
    id: 'session-1',
    roomId: 'room-1',
    roomCode: 'REAL1234ABCD',
    roomName: 'Real Championship Room',
    gameMode: 'multiplayer',
    aiDifficulty: null,
    humanParticipantId: 'p-rcb',
    humanFranchiseId: 'rcb',
    status: 'completed',
    currentSetCode: 'A',
    currentLotSequence: 1,
    totalPlayers: 0,
    initialPurse: 120,
    initialPurseInr: 1_200_000_000,
    rulesVersion: 'v1',
    minSquadSize: 15,
    maxSquadSize: 25,
    auctionTimerDuration: 15,
    bidIncrement: 0.1,
    currentBid: null,
    currentBidInr: null,
    previousBid: null,
    previousBidInr: null,
    leadingFranchiseId: null,
    leadingParticipantId: null,
    passedFranchiseIds: [],
    startedByParticipantId: 'p-rcb',
    stateVersion: 1,
    nextAiActionAt: null,
    aiPendingFranchiseId: null,
    timerExpiresAt: null,
    introPhase: 'none',
    introPoolType: null,
    introPoolCode: null,
    introCountdownEndsAt: null,
    soloInsight: null,
    startedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    serverNow: new Date().toISOString(),
    franchises: [],
    players: [],
    recentBids: [],
    setOrders: [],
    completedSetSummary: null,
    nextSetSummary: null,
    setOUnSoldLog: [],
    activity: [],
    currentPlayer: null,
    ...overrides,
  };
}

describe('Phase 17 — Storage Endpoint Hardening, UI No-Ack Resilience & Real Data Helpers', () => {
  let cleanupDb: () => Promise<void>;
  let presignCalls = 0;
  const inMemoryObjects = new Map<
    string,
    { body: Uint8Array; contentType: string; etag: string }
  >();

  const mockStorage: StorageBackend = {
    async putObject({ key, body, contentType }) {
      const etag = `"mock-${key.length}"`;
      inMemoryObjects.set(key, { body, contentType, etag });
      return { key, etag };
    },
    async getObject(key) {
      return inMemoryObjects.get(key) ?? null;
    },
    async getPresignedUrl(key) {
      presignCalls += 1;
      return `https://mock.storage.local/${key}?sig=test`;
    },
    async deleteObject(key) {
      inMemoryObjects.delete(key);
    },
    async listObjects(prefix = '') {
      return Array.from(inMemoryObjects.keys()).filter((k) =>
        k.startsWith(prefix)
      );
    },
  };

  beforeEach(async () => {
    const setup = await setupTestDatabase({ seedPlayers: false });
    cleanupDb = setup.cleanup;
    presignCalls = 0;
    inMemoryObjects.clear();
    inMemoryObjects.set('players/sample.png', {
      body: new Uint8Array([137, 80, 78, 71]),
      contentType: 'image/png',
      etag: '"sample"',
    });
    setTestStorageBackend(mockStorage);
    clearRateLimitBuckets();
    setEnforceRateLimitsInTests(false);
  });

  afterEach(async () => {
    setEnforceRateLimitsInTests(false);
    clearRateLimitBuckets();
    setTestStorageBackend(null);
    await cleanupDb();
  });

  async function loginAdminCookie(): Promise<string> {
    const res = await adminLoginRoute(
      new NextRequest('http://localhost:3000/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: 'ipl-bidwars-local-dev-admin-key' }),
      })
    );
    const cookie = res.cookies.get(ADMIN_SESSION_COOKIE_NAME);
    return `${ADMIN_SESSION_COOKIE_NAME}=${cookie!.value}`;
  }

  describe('1. GET & DELETE /api/storage/objects Hardening', () => {
    it('requires admin auth for format=json presigning and rejects invalid/empty/traversal/leading-slash keys with 400 VALIDATION_ERROR', async () => {
      const adminCookie = await loginAdminCookie();

      // Unauthenticated presigned URL request -> 401 and never invokes storage presigner
      const unauthPresignRes = await getObjectRoute(
        new NextRequest(
          'http://localhost:3000/api/storage/objects?key=players/sample.png&format=json'
        )
      );
      expect(unauthPresignRes.status).toBe(401);
      expect(presignCalls).toBe(0);

      // Authenticated presigned URL request -> 200
      const authPresignRes = await getObjectRoute(
        new NextRequest(
          'http://localhost:3000/api/storage/objects?key=players/sample.png&format=json',
          { headers: { cookie: adminCookie } }
        )
      );
      expect(authPresignRes.status).toBe(200);
      expect(presignCalls).toBe(1);

      // Invalid keys rejected with 400 VALIDATION_ERROR
      for (const badKey of ['', '../secret', '/players/sample.png', 'a\\b']) {
        const getBadRes = await getObjectRoute(
          new NextRequest(
            `http://localhost:3000/api/storage/objects?key=${encodeURIComponent(badKey)}`
          )
        );
        expect(getBadRes.status).toBe(400);
        expect((await getBadRes.json()).code).toBe('VALIDATION_ERROR');

        const delBadRes = await deleteObjectRoute(
          new NextRequest(
            `http://localhost:3000/api/storage/objects?key=${encodeURIComponent(badKey)}`,
            { method: 'DELETE', headers: { cookie: adminCookie } }
          )
        );
        expect(delBadRes.status).toBe(400);
        expect((await delBadRes.json()).code).toBe('VALIDATION_ERROR');
      }

      // Public image stream still works for legitimate object key
      const streamRes = await getObjectRoute(
        new NextRequest(
          'http://localhost:3000/api/storage/objects?key=players/sample.png'
        )
      );
      expect(streamRes.status).toBe(200);
      expect(streamRes.headers.get('content-type')).toBe('image/png');
    });

    it('enforces IP rate limits with 429 RATE_LIMITED and Retry-After on GET presign, GET stream, and DELETE', async () => {
      const adminCookie = await loginAdminCookie();
      const clientIp = '203.0.113.91';
      setEnforceRateLimitsInTests(true);

      async function expectRateLimited(
        attempts: number,
        call: () => Promise<Response>
      ) {
        for (let i = 0; i < attempts; i++) {
          const res = await call();
          if (res.status === 429) {
            expect((await res.json()).code).toBe('RATE_LIMITED');
            expect(Number(res.headers.get('retry-after'))).toBeGreaterThanOrEqual(
              1
            );
            return;
          }
        }
        throw new Error(`Expected 429 within ${attempts} calls`);
      }

      // GET format=json (20/min)
      await expectRateLimited(21, () =>
        getObjectRoute(
          new NextRequest(
            'http://localhost:3000/api/storage/objects?key=players/sample.png&format=json',
            {
              headers: {
                cookie: adminCookie,
                'x-forwarded-for': clientIp,
              },
            }
          )
        )
      );

      // GET object stream (120/min)
      await expectRateLimited(121, () =>
        getObjectRoute(
          new NextRequest(
            'http://localhost:3000/api/storage/objects?key=players/sample.png',
            { headers: { 'x-forwarded-for': clientIp } }
          )
        )
      );

      // DELETE (20/min)
      await expectRateLimited(21, () =>
        deleteObjectRoute(
          new NextRequest(
            'http://localhost:3000/api/storage/objects?key=players/sample.png',
            {
              method: 'DELETE',
              headers: {
                cookie: adminCookie,
                'x-forwarded-for': clientIp,
              },
            }
          )
        )
      );
    });
  });

  describe('2. Zero Mock-Data Regression & Live UI Resilience Checks', () => {
    it('ensures /results, /squad, and /dashboard contain zero mock-data imports or hardcoded fake records', () => {
      const rootDir = process.cwd();
      const forbiddenTokens = [
        '@/lib/mock-data',
        'INITIAL_FRANCHISES',
        'MOCK_SQUAD_PLAYERS',
        'AuctioneerPro',
        'WARS26',
        'LOBBY01',
        'COMPL02',
      ];

      for (const relPath of [
        'src/app/results/page.tsx',
        'src/app/squad/page.tsx',
        'src/app/dashboard/page.tsx',
      ]) {
        const content = fs.readFileSync(path.join(rootDir, relPath), 'utf8');
        for (const token of forbiddenTokens) {
          expect(content, `${relPath} must not reference "${token}"`).not.toContain(
            token
          );
        }
      }

      // Verify LiveAuctionControlRoom routes all socket !res paths through handleSocketNoAck
      const controlRoomSrc = fs.readFileSync(
        path.join(rootDir, 'src/components/auction/LiveAuctionControlRoom.tsx'),
        'utf8'
      );
      expect(controlRoomSrc).toContain('const handleSocketNoAck = useCallback');
      expect(controlRoomSrc).toContain("handleSocketNoAck('placing your bid')");
      expect(controlRoomSrc).toContain(
        "handleSocketNoAck('passing on this player')"
      );
      expect(controlRoomSrc).toContain(
        "handleSocketNoAck('advancing to the next player')"
      );
      expect(controlRoomSrc).toContain(
        "handleSocketNoAck('re-auctioning this player')"
      );
      expect(controlRoomSrc).toContain(
        "handleSocketNoAck(\n            wasPaused ? 'resuming the auction' : 'pausing the auction'"
      );
    });

    it('derives accurate results standings, records, unsold pool, and switched-franchise squads from real snapshots', () => {
      const franchises = [
        makeMockFranchise({
          franchiseId: 'rcb',
          name: 'Royal Challengers Bengaluru',
          shortName: 'RCB',
          remainingPurse: 100,
          remainingPurseInr: 1_000_000_000,
          spentInr: 200_000_000,
          playersPurchased: 2,
          remainingSquadSlots: 23,
        }),
        makeMockFranchise({
          franchiseId: 'mi',
          name: 'Mumbai Indians',
          shortName: 'MI',
          remainingPurse: 104,
          remainingPurseInr: 1_040_000_000,
          spentInr: 160_000_000,
          playersPurchased: 1,
          remainingSquadSlots: 24,
        }),
      ];

      const players = [
        makeMockPlayer({
          playerId: 'pl-1',
          fullName: 'Domestic Star',
          sequenceNumber: 1,
          status: 'sold',
          finalSellingPrice: 12,
          finalSellingPriceInr: 120_000_000,
          winningFranchiseId: 'rcb',
          isOverseas: false,
          nationality: 'India',
        }),
        makeMockPlayer({
          playerId: 'pl-2',
          fullName: 'Overseas Paceman',
          sequenceNumber: 2,
          primaryRole: 'Bowler',
          status: 'sold',
          finalSellingPrice: 16,
          finalSellingPriceInr: 160_000_000,
          winningFranchiseId: 'mi',
          isOverseas: true,
          nationality: 'Australia',
        }),
        makeMockPlayer({
          playerId: 'pl-3',
          fullName: 'All-Rounder Backup',
          sequenceNumber: 3,
          primaryRole: 'All-rounder',
          status: 'sold',
          finalSellingPrice: 8,
          finalSellingPriceInr: 80_000_000,
          winningFranchiseId: 'rcb',
          isOverseas: true,
          nationality: 'England',
        }),
        makeMockPlayer({
          playerId: 'pl-4',
          fullName: 'Unsold Veteran',
          sequenceNumber: 4,
          status: 'unsold',
          isOverseas: true,
          nationality: 'South Africa',
        }),
      ];

      const session = makeMockSession({
        franchises,
        players,
        totalPlayers: players.length,
        setOUnSoldLog: [
          {
            playerId: 'pl-4',
            playerCode: 'IPL-A-004',
            playerName: 'Unsold Veteran',
            originalSet: 'A',
            nationality: 'South Africa',
            primaryRole: 'Batter',
            playerStatus: 'Capped',
            basePrice: 2,
            basePriceInr: 20_000_000,
            auctionRemarks: 'Unsold',
            createdAt: new Date().toISOString(),
          },
        ],
      });

      const results = deriveAuctionResultsSummary(session);
      expect(results.totalSoldPlayers).toBe(3);
      expect(results.totalSpent).toBe(36);
      expect(results.standings[0].franchiseId).toBe('rcb');
      expect(results.standings[0].playersPurchased).toBe(2);
      expect(results.standings[0].overseasFilled).toBe(1);
      expect(results.standings[0].topSignings[0].name).toBe('Domestic Star');
      expect(results.records.mostExpensiveSignee).toEqual({
        playerName: 'Overseas Paceman',
        franchiseName: 'Mumbai Indians',
        amount: 16,
      });
      expect(results.records.highestOverseasPurchase?.playerName).toBe(
        'Overseas Paceman'
      );
      expect(results.records.mostPlayersAcquired).toEqual({
        franchiseName: 'Royal Challengers Bengaluru',
        count: 2,
        spent: 20,
      });
      expect(results.records.biggestRemainingPurse).toEqual({
        franchiseName: 'Mumbai Indians',
        amount: 104,
      });
      expect(results.unsoldPool).toHaveLength(1);
      expect(results.unsoldPool[0].playerId).toBe('pl-4');

      // Switching franchise in squad helper changes roster, purse, and slots accurately
      const rcbSquad = deriveFranchiseSquadSummary(session, 'rcb')!;
      expect(rcbSquad.franchise.franchiseId).toBe('rcb');
      expect(rcbSquad.squadPlayers.map((p) => p.name)).toEqual([
        'Domestic Star',
        'All-Rounder Backup',
      ]);
      expect(rcbSquad.totalSpent).toBe(20);
      expect(rcbSquad.remainingPurse).toBe(100);
      expect(rcbSquad.remainingSlots).toBe(23);
      expect(rcbSquad.overseasCount).toBe(1);

      const miSquad = deriveFranchiseSquadSummary(session, 'mi')!;
      expect(miSquad.franchise.franchiseId).toBe('mi');
      expect(miSquad.squadPlayers.map((p) => p.name)).toEqual([
        'Overseas Paceman',
      ]);
      expect(miSquad.totalSpent).toBe(16);
      expect(miSquad.remainingPurse).toBe(104);
      expect(miSquad.remainingSlots).toBe(24);
      expect(miSquad.overseasCount).toBe(1);

      // Empty-lot session edge case handles nulls cleanly
      const emptySession = makeMockSession({
        franchises: [
          makeMockFranchise({
            franchiseId: 'csk',
            name: 'Chennai Super Kings',
            shortName: 'CSK',
          }),
        ],
        players: [],
        totalPlayers: 0,
      });
      const emptyResults = deriveAuctionResultsSummary(emptySession);
      expect(emptyResults.records.mostExpensiveSignee).toBeNull();
      expect(emptyResults.records.highestOverseasPurchase).toBeNull();
      expect(emptyResults.records.mostPlayersAcquired).toBeNull();
      expect(emptyResults.records.biggestRemainingPurse).toEqual({
        franchiseName: 'Chennai Super Kings',
        amount: 120,
      });
      expect(emptyResults.unsoldPool).toHaveLength(0);
    });
  });
});
