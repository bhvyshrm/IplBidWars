import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionActivityLog } from '@/db/schema';
import { INR_PER_CRORE, INR_PER_LAKH } from '@/lib/auction-rules';
import { BudgetPlanningService } from '@/lib/ai/budget-planning-service';
import { decideAiAction } from '@/lib/ai/decision-engine';
import { PlayerEvaluationService } from '@/lib/ai/player-evaluation-service';
import { PlayerScarcityService } from '@/lib/ai/player-scarcity-service';
import { SquadAnalysisService } from '@/lib/ai/squad-analysis-service';
import type { AiFranchiseContext, AiPublicPlayerView } from '@/lib/ai/ai-types';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  advanceNextPlayerInSession,
  getAuctionSessionByRoomId,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';

function makePlayer(overrides: Partial<AiPublicPlayerView> = {}): AiPublicPlayerView {
  return {
    playerId: '10000000-0000-0000-0000-000000000001',
    playerCode: 'M01',
    fullName: 'Verified Star Batter',
    setCode: 'A',
    playerTier: 'Indian',
    nationality: 'India',
    priceTier: 'Premium',
    primaryRole: 'Batter',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm medium',
    isCapped: true,
    isOverseas: false,
    age: 27,
    basePriceCrores: 2.0,
    basePriceInr: 20_000_000,
    stats: {
      matches: 85,
      innings: 82,
      runs: 2950,
      average: 41.5,
      strikeRate: 146.2,
      fifties: 22,
      hundreds: 3,
      wickets: 2,
      bowlingAverage: 42,
      economy: 8.8,
      recentFormScore: 82,
      format: 'T20',
      seasonRange: '2022-2025',
      source: 'Verified Test Dataset',
      verifiedAt: '2026-01-15',
    },
    ...overrides,
  };
}

function makeFranchise(overrides: Partial<AiFranchiseContext> = {}): AiFranchiseContext {
  return {
    franchiseId: 'mi',
    shortName: 'MI',
    participantId: '20000000-0000-0000-0000-000000000001',
    aiIdentifier: 'ai-1-mi',
    difficulty: 'medium',
    participantStatus: 'active',
    remainingPurseInr: 100 * INR_PER_CRORE,
    initialPurseInr: 100 * INR_PER_CRORE,
    playersPurchased: 0,
    remainingSquadSlots: 25,
    overseasCount: 0,
    purchasedPlayers: [],
    ...overrides,
  };
}

describe('Phase 3 Advanced Cricket Intelligence Engine', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    PlayerEvaluationService.clearCache();
    const setup = await setupTestDatabase();
    db = setup.db;
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  it('distinguishes verified complete statistics from missing statistics without fabricating data', () => {
    const verified = makePlayer();
    const unverified = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000002',
      fullName: 'Catalog Only Batter',
      age: null,
      stats: null,
    });

    const verifiedEval = PlayerEvaluationService.evaluatePlayer(verified);
    const missingEval = PlayerEvaluationService.evaluatePlayer(unverified);

    expect(verifiedEval.confidenceLevel).toBe('high');
    expect(verifiedEval.recentFormScore).not.toBeNull();
    expect(verifiedEval.recentFormScore!).toBeGreaterThan(70);
    expect(verifiedEval.dataCompleteness).toBeGreaterThan(0.75);
    expect(verifiedEval.overallQualityScore).toBeGreaterThan(75);

    expect(missingEval.confidenceLevel).toBe('low');
    expect(missingEval.recentFormScore).toBeNull();
    expect(missingEval.riskScore).toBeGreaterThan(verifiedEval.riskScore);
    expect(missingEval.concerns.some((c) => c.toLowerCase().includes('unavailable'))).toBe(true);
  });

  it('applies Bayesian sample-size shrinkage so tiny-sample outliers do not beat established performers', () => {
    const provenStar = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000003',
      fullName: 'Proven 75-Match Star',
      stats: {
        matches: 75,
        innings: 72,
        runs: 2600,
        average: 39.5,
        strikeRate: 145.0,
        recentFormScore: 78,
        format: 'T20',
        source: 'Verified Test Dataset',
      },
    });

    const fourMatchSample = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000004',
      fullName: 'Four Match Outlier',
      stats: {
        matches: 4,
        innings: 4,
        runs: 185,
        average: 61.6,
        strikeRate: 192.0,
        recentFormScore: 92,
        format: 'T20',
        source: 'Verified Test Dataset',
      },
    });

    const provenEval = PlayerEvaluationService.evaluatePlayer(provenStar);
    const tinyEval = PlayerEvaluationService.evaluatePlayer(fourMatchSample);

    expect(provenEval.confidenceLevel).toBe('high');
    expect(tinyEval.confidenceLevel).not.toBe('high');
    expect(tinyEval.riskScore).toBeGreaterThan(provenEval.riskScore);
    expect(provenEval.overallQualityScore).toBeGreaterThanOrEqual(tinyEval.overallQualityScore);
  });

  it('evaluates Batter, Pace Bowler, Spinner, All-rounder, and Wicketkeeper roles accurately and caches reproducibly', () => {
    const paceBowler = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000005',
      primaryRole: 'Bowler',
      bowlingStyle: 'Right-arm fast',
      stats: {
        matches: 64,
        wickets: 88,
        bowlingAverage: 21.4,
        economy: 7.45,
        recentFormScore: 80,
        format: 'T20',
        source: 'Verified Test Dataset',
      },
    });

    const spinner = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000006',
      primaryRole: 'Spinner',
      bowlingStyle: 'Right-arm leg-break',
      stats: {
        matches: 70,
        wickets: 95,
        bowlingAverage: 22.1,
        economy: 7.1,
        recentFormScore: 84,
        format: 'T20',
        source: 'Verified Test Dataset',
      },
    });

    const keeper = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000007',
      primaryRole: 'Wicketkeeper',
      bowlingStyle: null,
      stats: {
        matches: 90,
        innings: 85,
        runs: 2700,
        average: 36.2,
        strikeRate: 141.0,
        catches: 54,
        stumpings: 14,
        recentFormScore: 76,
        format: 'T20',
        source: 'Verified Test Dataset',
      },
    });

    const allRounder = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000008',
      primaryRole: 'All-rounder',
      bowlingStyle: 'Right-arm medium-fast',
      stats: {
        matches: 80,
        innings: 72,
        runs: 1850,
        average: 32.0,
        strikeRate: 148.0,
        wickets: 68,
        bowlingAverage: 26.5,
        economy: 8.1,
        recentFormScore: 85,
        format: 'T20',
        source: 'Verified Test Dataset',
      },
    });

    const paceEval = PlayerEvaluationService.evaluatePlayer(paceBowler);
    const spinEval = PlayerEvaluationService.evaluatePlayer(spinner);
    const wkEval = PlayerEvaluationService.evaluatePlayer(keeper);
    const arEval = PlayerEvaluationService.evaluatePlayer(allRounder);

    expect(paceEval.bowlingCategory).toBe('pace');
    expect(spinEval.bowlingCategory).toBe('spin');
    expect(wkEval.wicketkeepingScore).toBeGreaterThan(70);
    expect(arEval.allRoundScore).toBeGreaterThan(70);
    expect(arEval.versatilityScore).toBeGreaterThan(paceEval.versatilityScore);

    // Caching: second call returns strictly identical result reference
    const cachedRef = PlayerEvaluationService.evaluatePlayer(paceBowler);
    expect(cachedRef).toBe(paceEval);
  });

  it('values players dynamically based on squad composition, missing critical roles, scarcity, and integer INR budget protection', () => {
    const scarceKeeper = makePlayer({
      playerId: '10000000-0000-0000-0000-000000000009',
      fullName: 'Premier Wicketkeeper',
      primaryRole: 'Wicketkeeper',
      bowlingStyle: null,
      basePriceCrores: 2.0,
      basePriceInr: 20_000_000,
    });

    const keeperNeedyTeam = makeFranchise({
      franchiseId: 'csk',
      shortName: 'CSK',
      playersPurchased: 5,
      remainingSquadSlots: 20,
      remainingPurseInr: 70 * INR_PER_CRORE,
      purchasedPlayers: [
        { playerId: 'b1', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 60_000_000 },
        { playerId: 'b2', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 60_000_000 },
        { playerId: 'p1', primaryRole: 'Bowler', bowlingStyle: 'Right-arm fast', isOverseas: false, isCapped: true, priceInr: 70_000_000 },
        { playerId: 's1', primaryRole: 'Spinner', bowlingStyle: 'Slow left-arm orthodox', isOverseas: false, isCapped: true, priceInr: 60_000_000 },
        { playerId: 'a1', primaryRole: 'All-rounder', bowlingStyle: 'Right-arm medium', isOverseas: false, isCapped: true, priceInr: 50_000_000 },
      ],
    });

    const keeperSaturatedTeam = makeFranchise({
      franchiseId: 'rcb',
      shortName: 'RCB',
      playersPurchased: 5,
      remainingSquadSlots: 20,
      remainingPurseInr: 45 * INR_PER_CRORE,
      purchasedPlayers: [
        { playerId: 'w1', primaryRole: 'Wicketkeeper', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 180_000_000 },
        { playerId: 'w2', primaryRole: 'Wicketkeeper', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 140_000_000 },
        { playerId: 'w3', primaryRole: 'Wicketkeeper', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 120_000_000 },
        { playerId: 'b3', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 60_000_000 },
        { playerId: 'b4', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 50_000_000 },
      ],
    });

    const scarcePool = PlayerScarcityService.summarizeRemainingPool([
      { playerId: scarceKeeper.playerId, primaryRole: 'Wicketkeeper', bowlingStyle: null, isOverseas: false, isCapped: true },
      { playerId: 'k2', primaryRole: 'Wicketkeeper', bowlingStyle: null, isOverseas: false, isCapped: false },
      { playerId: 'bat1', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true },
    ]);

    const abundantPool = PlayerScarcityService.summarizeRemainingPool(
      Array.from({ length: 20 }, (_, i) => ({
        playerId: `wk-${i}`,
        primaryRole: 'Wicketkeeper' as const,
        bowlingStyle: null,
        isOverseas: false,
        isCapped: true,
      }))
    );

    const lot = {
      currentBidCrores: 2.75,
      currentBidInr: 27_500_000,
      leadingFranchiseId: 'mi',
      passedFranchiseIds: [],
      nextValidBidCrores: 3.0,
      nextValidBidInr: 30_000_000,
    };

    const cskDecision = decideAiAction(scarceKeeper, keeperNeedyTeam, lot, undefined, {
      remainingPool: scarcePool,
    });
    const rcbDecision = decideAiAction(scarceKeeper, keeperSaturatedTeam, lot, undefined, {
      remainingPool: abundantPool,
    });

    // Intrinsic player quality does NOT change between franchises
    expect(cskDecision.valuation.generalPlayerQuality).toBe(
      rcbDecision.valuation.generalPlayerQuality
    );
    // Franchise-specific valuation and priority differ sharply by squad composition & scarcity
    expect(cskDecision.valuation.franchiseSpecificValue).toBeGreaterThan(
      rcbDecision.valuation.franchiseSpecificValue
    );
    expect(cskDecision.valuation.maxWillingnessInr).toBeGreaterThan(
      rcbDecision.valuation.maxWillingnessInr
    );
    expect(cskDecision.valuation.priorityTier).toBe('critical_need');
    expect(rcbDecision.valuation.expectedRoleContribution).toBe('redundant');
    expect(cskDecision.action).toBe('BID');
    expect(rcbDecision.action).toBe('PASS');

    // Budget reserve protection check in strict integer INR
    const squeezedSquad = SquadAnalysisService.analyzeSquad(
      makeFranchise({
        playersPurchased: 10,
        remainingSquadSlots: 15,
        remainingPurseInr: 3 * INR_PER_CRORE, // Need 5 more to min 15; after 1 buy, 4*50L = 2Cr protected -> 1Cr max
      })
    );
    const budget = BudgetPlanningService.planBudget(squeezedSquad);
    expect(budget.protectedReserveInr).toBeGreaterThanOrEqual(200 * INR_PER_LAKH);
    expect(budget.spendableBudgetInr).toBeLessThanOrEqual(100 * INR_PER_LAKH);
    expect(Number.isInteger(budget.maxAffordableForLotInr)).toBe(true);
  });

  it('persists Phase 3 decision explanations in DB activity metadata, provides soloInsight only in single-player, and isolates multiplayer', async () => {
    const solo = await createSinglePlayerSession({
      franchiseId: 'mi',
      aiOpponentCount: 3,
      difficulty: 'hard',
      playerName: 'Solo Manager',
      rulesAcknowledged: true,
    });

    const turn1 = await processPendingAiTurnInSession(solo.room.id, {
      forceImmediate: true,
    });
    expect(turn1.ok).toBe(true);
    if (!turn1.ok) throw new Error(turn1.error);
    expect(turn1.decision?.cricketEvaluation).toBeDefined();
    expect(turn1.decision?.explanation.headline.length).toBeGreaterThan(0);

    const dbLogs = await db
      .select()
      .from(auctionActivityLog)
      .where(eq(auctionActivityLog.auctionSessionId, turn1.session.id));
    const aiLogWithMeta = dbLogs.find((l) => l.isAi && l.metadata !== null);
    expect(aiLogWithMeta).toBeDefined();
    expect(aiLogWithMeta?.metadata?.qualityScore).toBeTypeOf('number');
    expect(aiLogWithMeta?.metadata?.franchiseValueScore).toBeTypeOf('number');
    expect(aiLogWithMeta?.metadata?.confidenceLevel).toBe('low'); // seed players have stats: null

    // Snapshot exposes soloInsight ONLY in single-player
    expect(turn1.session.soloInsight).toBeDefined();
    expect(turn1.session.soloInsight?.hasVerifiedStats).toBe(false);
    expect(turn1.session.soloInsight?.confidenceLevel).toBe('low');
    expect(turn1.session.soloInsight?.scarcity.roleRemainingCount).toBeGreaterThan(0);

    // Multiplayer session must NOT expose soloInsight
    const host = await createRoom({
      hostName: 'HostUser',
      roomName: 'Friends Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'mi',
    });
    const p2 = await joinRoom({
      code: host.room.code,
      displayName: 'Friend2',
      franchiseId: 'csk',
    });
    await selectFranchise(host.room.id, p2.participantId, 'csk');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, p2.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, p2.participantId, true);
    await startAuction(host.room.id, host.participantId, { initialSetCode: 'A' });

    const mpSnapshot = await getAuctionSessionByRoomId(host.room.id);
    expect(mpSnapshot?.gameMode).toBe('multiplayer');
    expect(mpSnapshot?.soloInsight).toBeNull();
  });

  it(
    'runs multi-session simulations across difficulties and opponent counts with valid balanced purses and zero rule violations',
    async () => {
      const configs = [
        { franchiseId: 'rcb', aiOpponentCount: 1 as const, difficulty: 'easy' as const },
        { franchiseId: 'csk', aiOpponentCount: 5 as const, difficulty: 'medium' as const },
        { franchiseId: 'kkr', aiOpponentCount: 9 as const, difficulty: 'hard' as const },
      ];

      const sessionIds = new Set<string>();

      for (const cfg of configs) {
        const created = await createSinglePlayerSession({
          franchiseId: cfg.franchiseId,
          aiOpponentCount: cfg.aiOpponentCount,
          difficulty: cfg.difficulty,
          playerName: `Manager ${cfg.franchiseId}`,
          rulesAcknowledged: true,
        });
        sessionIds.add(created.session.id);

        let currentSnap = created.session;
        // Simulate up to 6 lots per session via server AI engine + resolution
        for (let lotIdx = 0; lotIdx < 6; lotIdx++) {
          if (currentSnap.status === 'completed') break;
          if (currentSnap.status === 'set_completed') {
            const adv = await advanceNextPlayerInSession(
              created.room.id,
              created.participantId
            );
            if (!adv.ok) break;
            currentSnap = adv.session;
          }

          let aiSteps = 0;
          while (currentSnap.status === 'active' && aiSteps < 20) {
            const res = await processPendingAiTurnInSession(created.room.id, {
              forceImmediate: true,
            });
            expect(res.ok).toBe(true);
            if (!res.ok) break;
            currentSnap = res.session;
            if (!res.acted) break;
            aiSteps += 1;
          }

          if (currentSnap.status === 'active') {
            const settled = await resolveCurrentLotInSession(created.room.id);
            expect(settled.ok).toBe(true);
            if (settled.ok) {
              currentSnap = settled.session;
            }
          }

          if (
            currentSnap.status === 'paused' ||
            currentSnap.currentPlayer?.status === 'sold' ||
            currentSnap.currentPlayer?.status === 'unsold'
          ) {
            const adv = await advanceNextPlayerInSession(
              created.room.id,
              created.participantId
            );
            if (adv.ok) currentSnap = adv.session;
          }
        }

        // Verify invariants across all franchises in the simulated session
        for (const f of currentSnap.franchises) {
          expect(f.remainingPurseInr).toBeGreaterThanOrEqual(0);
          expect(f.remainingPurseInr + f.spentInr).toBe(f.initialPurseInr);
          expect(f.playersPurchased).toBeLessThanOrEqual(currentSnap.maxSquadSize);
        }
      }

      expect(sessionIds.size).toBe(3);
    },
    30_000
  );
});
