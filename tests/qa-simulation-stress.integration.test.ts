import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { count } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { players, type AiDifficulty } from '@/db/schema';
import { seedPlayerPool, loadSeedPlayersFromFile } from '@/db/seed-players';
import {
  calculateNextValidBid,
  croresToInr,
  INITIAL_PURSE_INR,
  MAIN_SET_CODES,
} from '@/lib/auction-rules';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import { checkSlidingWindowLimit, clearRateLimitBuckets } from '@/lib/api/rate-limit';
import { decideAiAction } from '@/lib/ai/decision-engine';
import { PlayerScarcityService } from '@/lib/ai/player-scarcity-service';
import type {
  AiFranchiseContext,
  AiPublicPlayerView,
} from '@/lib/ai/ai-types';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  getAuctionSessionByRoomId,
  passLotInSession,
  placeBidInSession,
  resolveCurrentLotInSession,
  setPausedInSession,
} from '@/lib/services/auction-service';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
  verifyParticipantMembershipById,
} from '@/lib/services/room-service';
import { GET as getRoomRoute } from '@/app/api/rooms/[code]/route';
import { GET as getRoomAuctionRoute } from '@/app/api/rooms/[code]/auction/route';
import { POST as enterSetMpRoute } from '@/app/api/rooms/[code]/auction/enter-set/route';
import { GET as getSpSessionRoute } from '@/app/api/single-player/[code]/route';
import { getRoomCookieName } from '@/lib/auth/guest-session';

function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const arr = [...items];
  let s = seed >>> 0;
  for (let i = arr.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

describe('Phase 6 QA, Concurrency Stress, Security & 500-Auction Simulation Lab', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    clearRateLimitBuckets();
    const setup = await setupTestDatabase();
    db = setup.db;
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  it('validates the 300-player definitive catalog, integer INR pricing, Set A-P integrity, and idempotent re-seeding', async () => {
    const seedRows = loadSeedPlayersFromFile();
    expect(seedRows.length).toBe(300);

    const setCodesPresent = new Set(seedRows.map((r) => r.setCode));
    for (const code of MAIN_SET_CODES) {
      expect(setCodesPresent.has(code)).toBe(true);
    }
    expect(setCodesPresent.has('O')).toBe(false);

    const validBasePricesInr = new Set([5_000_000, 10_000_000, 20_000_000]);
    const uniqueNames = new Set<string>();
    const uniqueCodes = new Set<string>();

    for (const r of seedRows) {
      expect(typeof r.basePriceInr).toBe('number');
      expect(Number.isInteger(r.basePriceInr!)).toBe(true);
      expect(validBasePricesInr.has(r.basePriceInr!)).toBe(true);
      uniqueNames.add(r.normalizedName);
      if (r.playerCode) uniqueCodes.add(r.playerCode);
    }
    expect(uniqueNames.size).toBe(300);
    expect(uniqueCodes.size).toBe(300);

    // Re-running seedPlayerPool must remain completely idempotent
    const secondRun = await seedPlayerPool(db);
    expect(secondRun.inserted).toBe(0);
    const [dbCount] = await db.select({ total: count() }).from(players);
    expect(dbCount.total).toBe(300);
  });

  it('enforces API authentication, single-player/multiplayer isolation, rate limiting, and pause concurrency safety', async () => {
    const solo = await createSinglePlayerSession({
      franchiseId: 'mi',
      aiOpponentCount: 3,
      difficulty: 'medium',
      playerName: 'SecurityOwner',
      rulesAcknowledged: true,
    });

    // 1. Unauthenticated requests to solo session or cross-mode endpoints must return 401
    const unauthRoomRes = await getRoomRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${solo.room.code}`),
      { params: Promise.resolve({ code: solo.room.code }) }
    );
    expect(unauthRoomRes.status).toBe(401);

    const unauthAuctionRes = await getRoomAuctionRoute(
      new NextRequest(`http://localhost:3000/api/rooms/${solo.room.code}/auction`),
      { params: Promise.resolve({ code: solo.room.code }) }
    );
    expect(unauthAuctionRes.status).toBe(401);

    const unauthSpRes = await getSpSessionRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${solo.room.code}`),
      { params: Promise.resolve({ code: solo.room.code }) }
    );
    expect(unauthSpRes.status).toBe(401);

    // 2. Socket membership & multiplayer REST routes must reject single-player rooms
    await expect(
      verifyParticipantMembershipById(solo.room.id, solo.participantId)
    ).rejects.toMatchObject({ code: 'SINGLE_PLAYER_ROOM' });

    const cookieHeader = `${getRoomCookieName(solo.room.code)}=${solo.sessionToken}`;
    const mpEnterOnSolo = await enterSetMpRoute(
      new NextRequest(
        `http://localhost:3000/api/rooms/${solo.room.code}/auction/enter-set`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieHeader,
          },
          body: JSON.stringify({ setCode: 'B' }),
        }
      ),
      { params: Promise.resolve({ code: solo.room.code }) }
    );
    expect(mpEnterOnSolo.status).toBe(400);

    // 3. Sliding-window rate limiter rejects floods past limit and recovers cleanly after window
    for (let i = 0; i < 5; i++) {
      expect(
        checkSlidingWindowLimit({
          key: 'test-scope:1.2.3.4',
          limit: 5,
          windowMs: 60_000,
          nowMs: 1_000_000,
        }).allowed
      ).toBe(true);
    }
    expect(
      checkSlidingWindowLimit({
        key: 'test-scope:1.2.3.4',
        limit: 5,
        windowMs: 60_000,
        nowMs: 1_000_000,
      }).allowed
    ).toBe(false);
    expect(
      checkSlidingWindowLimit({
        key: 'test-scope:1.2.3.4',
        limit: 5,
        windowMs: 60_000,
        nowMs: 1_061_000,
      }).allowed
    ).toBe(true);

    // 4. Pausing blocks lot resolution safely while resumed auction continues cleanly
    const paused = await setPausedInSession(solo.room.id, solo.participantId, true);
    expect(paused.ok).toBe(true);
    const resolveWhilePaused = await resolveCurrentLotInSession(solo.room.id);
    expect(resolveWhilePaused.ok).toBe(true);
    if (resolveWhilePaused.ok) {
      expect(resolveWhilePaused.resolvedOutcome).toBeUndefined();
      expect(resolveWhilePaused.session.status).toBe('paused');
    }

    const resumed = await setPausedInSession(solo.room.id, solo.participantId, false);
    expect(resumed.ok).toBe(true);
    if (resumed.ok) {
      expect(resumed.session.status).toBe('active');
    }
  });

  it('guarantees zero double-bids or double-sales under concurrent multiplayer and AI racing requests', async () => {
    const host = await createRoom({
      hostName: 'RaceHost',
      roomName: 'Concurrency Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'mi',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'RaceGuest',
      franchiseId: 'csk',
    });
    await selectFranchise(host.room.id, guest.participantId, 'csk');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);
    await startAuction(host.room.id, host.participantId, { initialSetCode: 'A' });

    const snap = (await getAuctionSessionByRoomId(host.room.id))!;
    const base = snap.currentPlayer!.basePrice;

    // Two managers race simultaneously for the exact same opening bid amount
    const [resA, resB] = await Promise.all([
      placeBidInSession(host.room.id, host.participantId, base),
      placeBidInSession(host.room.id, guest.participantId, base),
    ]);

    const acceptedCount = [resA, resB].filter((r) => r.ok).length;
    const staleRejectedCount = [resA, resB].filter(
      (r) => !r.ok && r.code === 'STALE_BID'
    ).length;
    expect(acceptedCount).toBe(1);
    expect(staleRejectedCount).toBe(1);

    // Concurrent lot resolution race -> exactly ONE outcome resolves and purse is deducted ONCE
    const [settle1, settle2] = await Promise.all([
      resolveCurrentLotInSession(host.room.id),
      resolveCurrentLotInSession(host.room.id),
    ]);
    expect(settle1.ok).toBe(true);
    expect(settle2.ok).toBe(true);
    const settledOutcomes = [settle1, settle2].filter(
      (s) => s.ok && s.resolvedOutcome?.type === 'SOLD'
    );
    expect(settledOutcomes).toHaveLength(1);

    const postSnap = (await getAuctionSessionByRoomId(host.room.id))!;
    const totalRemainingInr = postSnap.franchises.reduce(
      (acc, f) => acc + f.remainingPurseInr,
      0
    );
    expect(totalRemainingInr).toBe(2 * INITIAL_PURSE_INR - croresToInr(base));

    // Also verify human pass + concurrent AI tick on single-player never double-acts
    const solo = await createSinglePlayerSession({
      franchiseId: 'kkr',
      aiOpponentCount: 3,
      difficulty: 'hard',
      playerName: 'PassRacer',
      rulesAcknowledged: true,
    });
    const [passRes, tickRes1, tickRes2] = await Promise.all([
      passLotInSession(solo.room.id, solo.participantId),
      processPendingAiTurnInSession(solo.room.id, { forceImmediate: true }),
      processPendingAiTurnInSession(solo.room.id, { forceImmediate: true }),
    ]);
    expect(passRes.ok).toBe(true);
    expect(tickRes1.ok).toBe(true);
    expect(tickRes2.ok).toBe(true);
    const soloAfter = (await getAuctionSessionByRoomId(solo.room.id))!;
    expect(
      soloAfter.franchises.every(
        (f) => f.remainingPurseInr + f.spentInr === f.initialPurseInr
      )
    ).toBe(true);
  });

  it(
    'runs 500 complete simulated auctions across all franchises, difficulties, and opponent counts and verifies zero invalid bids or purse errors',
    () => {
      const seedRows = loadSeedPlayersFromFile();
      const allCatalogPlayers: AiPublicPlayerView[] = seedRows.map((r, idx) => ({
        playerId: `sim-plr-${idx}`,
        playerCode: r.playerCode ?? `P${idx}`,
        fullName: r.fullName,
        setCode: r.setCode ?? 'A',
        playerTier: r.playerTier ?? undefined,
        nationality: r.nationality,
        priceTier: r.priceTier ?? 'Standard',
        primaryRole: r.primaryRole,
        battingStyle: r.battingStyle,
        bowlingStyle: r.bowlingStyle ?? null,
        isCapped: Boolean(r.isCapped),
        isOverseas: Boolean(r.isOverseas),
        age: r.age ?? null,
        basePriceCrores: Number(r.basePrice),
        basePriceInr: r.basePriceInr ?? 0,
        stats: r.stats ?? null,
      }));

      const difficulties: AiDifficulty[] = ['easy', 'medium', 'hard'];
      const aiCounts = [1, 3, 5, 9] as const;
      const SIM_COUNT = 500;

      let completedAuctions = 0;
      let totalInvalidBids = 0;
      let totalNegativePurses = 0;
      let totalDuplicatePurchases = 0;
      let totalOverseasViolations = 0;
      let totalDecisions = 0;
      let totalDecisionMs = 0;

      const difficultyStats: Record<
        AiDifficulty,
        {
          sold: number;
          unsold: number;
          avgPurseLeftCr: number;
          avgSpentCr: number;
          totalTeams: number;
          avgSquadSize: number;
          teamsWithWkPct: number;
          teamsWithSpinPct: number;
          teamsWithPacePct: number;
          _withWk: number;
          _withSpin: number;
          _withPace: number;
        }
      > = {
        easy: {
          sold: 0,
          unsold: 0,
          avgPurseLeftCr: 0,
          avgSpentCr: 0,
          totalTeams: 0,
          avgSquadSize: 0,
          teamsWithWkPct: 0,
          teamsWithSpinPct: 0,
          teamsWithPacePct: 0,
          _withWk: 0,
          _withSpin: 0,
          _withPace: 0,
        },
        medium: {
          sold: 0,
          unsold: 0,
          avgPurseLeftCr: 0,
          avgSpentCr: 0,
          totalTeams: 0,
          avgSquadSize: 0,
          teamsWithWkPct: 0,
          teamsWithSpinPct: 0,
          teamsWithPacePct: 0,
          _withWk: 0,
          _withSpin: 0,
          _withPace: 0,
        },
        hard: {
          sold: 0,
          unsold: 0,
          avgPurseLeftCr: 0,
          avgSpentCr: 0,
          totalTeams: 0,
          avgSquadSize: 0,
          teamsWithWkPct: 0,
          teamsWithSpinPct: 0,
          teamsWithPacePct: 0,
          _withWk: 0,
          _withSpin: 0,
          _withPace: 0,
        },
      };

      for (let simIdx = 0; simIdx < SIM_COUNT; simIdx++) {
        const diff = difficulties[simIdx % difficulties.length];
        const aiCount = aiCounts[simIdx % aiCounts.length];
        const humanMeta = FRANCHISE_CATALOG[simIdx % FRANCHISE_CATALOG.length];
        const aiCatalog = FRANCHISE_CATALOG.filter((f) => f.id !== humanMeta.id).slice(
          0,
          aiCount
        );

        // Simulate realistic 120-player auction pool across Sets A..P (full squad competition)
        const pool = seededShuffle(allCatalogPlayers, simIdx + 17).slice(0, 110);
        const teams: AiFranchiseContext[] = aiCatalog.map((f, idx) => ({
          franchiseId: f.id,
          shortName: f.shortName,
          participantId: `sim-p-${idx}`,
          aiIdentifier: `ai-${idx + 1}-${f.id}`,
          difficulty: diff,
          participantStatus: 'active',
          remainingPurseInr: INITIAL_PURSE_INR,
          initialPurseInr: INITIAL_PURSE_INR,
          playersPurchased: 0,
          remainingSquadSlots: 25,
          overseasCount: 0,
          purchasedPlayers: [],
        }));

        const purchasedPlayerIds = new Set<string>();
        const remainingEntries = pool.map((p) => ({
          playerId: p.playerId,
          primaryRole: p.primaryRole,
          bowlingStyle: p.bowlingStyle ?? null,
          isOverseas: p.isOverseas,
          isCapped: p.isCapped,
        }));

        for (let lotIdx = 0; lotIdx < pool.length; lotIdx++) {
          const player = pool[lotIdx];
          const remainingPoolSummary = PlayerScarcityService.summarizeRemainingPool(
            remainingEntries.slice(lotIdx)
          );

          let currentBidCrores: number | null = null;
          let currentBidInr: number | null = null;
          let leadingIdx: number | null = null;
          const passed = new Set<string>();

          let roundGuard = 0;
          while (roundGuard < 40) {
            let anyBidInPass = false;

            for (let tIdx = 0; tIdx < teams.length; tIdx++) {
              if (tIdx === leadingIdx) continue;
              const team = teams[tIdx];
              if (passed.has(team.franchiseId)) continue;

              const nextBidCrores = calculateNextValidBid(
                currentBidCrores,
                player.basePriceCrores
              );
              const nextBidInr = croresToInr(nextBidCrores);

              const t0 = performance.now();
              const decision = decideAiAction(
                player,
                team,
                {
                  currentBidCrores,
                  currentBidInr,
                  leadingFranchiseId:
                    leadingIdx !== null ? teams[leadingIdx].franchiseId : null,
                  passedFranchiseIds: Array.from(passed),
                  nextValidBidCrores: nextBidCrores,
                  nextValidBidInr: nextBidInr,
                },
                { minSquadSize: 15, maxSquadSize: 25 },
                { remainingPool: remainingPoolSummary }
              );
              totalDecisionMs += performance.now() - t0;
              totalDecisions += 1;

              if (decision.action === 'BID') {
                // Validate strict rules against decision
                if (
                  decision.nextValidBidInr > team.remainingPurseInr ||
                  decision.nextValidBidInr > decision.valuation.maxWillingnessInr ||
                  team.remainingSquadSlots <= 0 ||
                  (player.isOverseas && team.overseasCount >= 8)
                ) {
                  totalInvalidBids += 1;
                }
                currentBidCrores = nextBidCrores;
                currentBidInr = nextBidInr;
                leadingIdx = tIdx;
                anyBidInPass = true;
              } else {
                passed.add(team.franchiseId);
              }
            }

            if (!anyBidInPass) break;
            roundGuard += 1;
          }

          if (leadingIdx !== null && currentBidInr !== null) {
            const winner = teams[leadingIdx];
            if (purchasedPlayerIds.has(player.playerId)) {
              totalDuplicatePurchases += 1;
            }
            purchasedPlayerIds.add(player.playerId);

            winner.remainingPurseInr -= currentBidInr;
            winner.playersPurchased += 1;
            winner.remainingSquadSlots -= 1;
            if (player.isOverseas) winner.overseasCount += 1;
            winner.purchasedPlayers = [
              ...(winner.purchasedPlayers ?? []),
              {
                playerId: player.playerId,
                primaryRole: player.primaryRole,
                bowlingStyle: player.bowlingStyle ?? null,
                isOverseas: player.isOverseas,
                isCapped: player.isCapped,
                priceInr: currentBidInr,
              },
            ];
            difficultyStats[diff].sold += 1;
          } else {
            difficultyStats[diff].unsold += 1;
          }
        }

        for (const t of teams) {
          if (t.remainingPurseInr < 0) totalNegativePurses += 1;
          if (t.overseasCount > 8) totalOverseasViolations += 1;
          const purchases = t.purchasedPlayers ?? [];
          if (purchases.some((p) => p.primaryRole === 'Wicketkeeper')) {
            difficultyStats[diff]._withWk += 1;
          }
          if (purchases.some((p) => p.primaryRole === 'Spinner')) {
            difficultyStats[diff]._withSpin += 1;
          }
          if (purchases.some((p) => p.primaryRole === 'Bowler')) {
            difficultyStats[diff]._withPace += 1;
          }
          difficultyStats[diff].avgPurseLeftCr += t.remainingPurseInr / 10_000_000;
          difficultyStats[diff].avgSpentCr +=
            (t.initialPurseInr - t.remainingPurseInr) / 10_000_000;
          difficultyStats[diff].avgSquadSize += t.playersPurchased;
          difficultyStats[diff].totalTeams += 1;
        }
        completedAuctions += 1;
      }

      for (const diff of difficulties) {
        const s = difficultyStats[diff];
        s.avgPurseLeftCr = Number((s.avgPurseLeftCr / s.totalTeams).toFixed(2));
        s.avgSpentCr = Number((s.avgSpentCr / s.totalTeams).toFixed(2));
        s.avgSquadSize = Number((s.avgSquadSize / s.totalTeams).toFixed(2));
        s.teamsWithWkPct = Number(((s._withWk / s.totalTeams) * 100).toFixed(1));
        s.teamsWithSpinPct = Number(((s._withSpin / s.totalTeams) * 100).toFixed(1));
        s.teamsWithPacePct = Number(((s._withPace / s.totalTeams) * 100).toFixed(1));
      }

      const avgDecisionLatencyMs = Number(
        (totalDecisionMs / Math.max(1, totalDecisions)).toFixed(4)
      );

      console.info(
        `[SIM-500-LAB] completed=${completedAuctions}/${SIM_COUNT} totalDecisions=${totalDecisions} avgDecisionLatencyMs=${avgDecisionLatencyMs}ms invalidBids=${totalInvalidBids} negPurse=${totalNegativePurses} dupPurchases=${totalDuplicatePurchases} overseasViolations=${totalOverseasViolations}`
      );
      console.info('[SIM-500-BY-DIFFICULTY]', JSON.stringify(difficultyStats));

      expect(completedAuctions).toBe(SIM_COUNT);
      expect(totalInvalidBids).toBe(0);
      expect(totalNegativePurses).toBe(0);
      expect(totalDuplicatePurchases).toBe(0);
      expect(totalOverseasViolations).toBe(0);
    },
    30_000
  );
});
