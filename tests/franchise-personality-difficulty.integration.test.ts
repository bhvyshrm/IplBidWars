import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionActivityLog } from '@/db/schema';
import { INR_PER_CRORE } from '@/lib/auction-rules';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { computeAiResponseSchedule } from '@/lib/ai/ai-scheduler';
import { BudgetPlanningService } from '@/lib/ai/budget-planning-service';
import { decideAiAction } from '@/lib/ai/decision-engine';
import {
  getFranchisePersonality,
  getPublicFranchisePersonality,
  listPublicFranchisePersonalities,
  validateFranchisePersonality,
} from '@/lib/ai/franchise-personalities';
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
    playerId: '30000000-0000-0000-0000-000000000001',
    playerCode: 'M01',
    fullName: 'Frontline Spinner',
    setCode: 'A',
    playerTier: 'Indian',
    nationality: 'India',
    priceTier: 'Premium',
    primaryRole: 'Spinner',
    battingStyle: 'Right-hand bat',
    bowlingStyle: 'Right-arm leg-break',
    isCapped: true,
    isOverseas: false,
    age: 25,
    basePriceCrores: 2.0,
    basePriceInr: 20_000_000,
    stats: {
      matches: 68,
      wickets: 92,
      economy: 7.15,
      bowlingAverage: 21.8,
      recentFormScore: 81,
      format: 'T20',
      source: 'Verified Test Dataset',
    },
    ...overrides,
  };
}

function makeFranchise(overrides: Partial<AiFranchiseContext> = {}): AiFranchiseContext {
  return {
    franchiseId: 'kkr',
    shortName: 'KKR',
    participantId: '40000000-0000-0000-0000-000000000001',
    aiIdentifier: 'ai-1-kkr',
    difficulty: 'hard',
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

describe('Phase 4 Franchise Personalities & AI Difficulty System', () => {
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

  it('defines and validates distinct personality configurations for all 10 IPL franchises', () => {
    const profiles = listPublicFranchisePersonalities();
    expect(profiles).toHaveLength(10);

    for (const f of FRANCHISE_CATALOG) {
      const full = getFranchisePersonality(f.id);
      const pub = getPublicFranchisePersonality(f.id);
      expect(full.franchiseId).toBe(f.id);
      expect(pub.isFictionalProfile).toBe(true);
      expect(pub.strategicTendencies.length).toBeGreaterThan(0);
      expect(full.aggression).toBeGreaterThanOrEqual(0);
      expect(full.aggression).toBeLessThanOrEqual(100);
    }

    // Bounds clamping validation test
    const clamped = validateFranchisePersonality({
      ...getFranchisePersonality('mi'),
      aggression: 150,
      budgetConservatism: -20,
    });
    expect(clamped.aggression).toBe(100);
    expect(clamped.budgetConservatism).toBe(0);
  });

  it('changes player priority by franchise personality while preserving intrinsic player quality and rule caps', () => {
    const spinner = makePlayer({
      playerId: '30000000-0000-0000-0000-000000000010',
      fullName: 'Frontline Mystery Spinner',
      primaryRole: 'Spinner',
      bowlingStyle: 'Right-arm off-break',
    });

    const lot = {
      currentBidCrores: null,
      currentBidInr: null,
      leadingFranchiseId: null,
      passedFranchiseIds: [],
      nextValidBidCrores: 2.0,
      nextValidBidInr: 20_000_000,
    };

    // Compare spin-heavy KKR vs pace-power SRH on identical empty roster
    const kkrDecision = decideAiAction(
      spinner,
      makeFranchise({ franchiseId: 'kkr', shortName: 'KKR' }),
      lot
    );
    const srhDecision = decideAiAction(
      spinner,
      makeFranchise({ franchiseId: 'srh', shortName: 'SRH' }),
      lot
    );

    // Personality NEVER alters intrinsic cricket quality
    expect(kkrDecision.valuation.generalPlayerQuality).toBe(
      srhDecision.valuation.generalPlayerQuality
    );
    expect(kkrDecision.valuation.personalityPreferenceScore).toBeGreaterThan(
      srhDecision.valuation.personalityPreferenceScore
    );
    expect(kkrDecision.valuation.franchiseSpecificValue).toBeGreaterThan(
      srhDecision.valuation.franchiseSpecificValue
    );

    // Compare aggressive PBKS vs conservative CSK on a young impact all-rounder
    const youngImpactAr = makePlayer({
      playerId: '30000000-0000-0000-0000-000000000011',
      fullName: 'Explosive Young All-rounder',
      primaryRole: 'All-rounder',
      bowlingStyle: 'Right-arm fast-medium',
      isCapped: false,
      age: 21,
      stats: null,
    });

    const pbksDecision = decideAiAction(
      youngImpactAr,
      makeFranchise({ franchiseId: 'pbks', shortName: 'PBKS' }),
      lot
    );
    const cskDecision = decideAiAction(
      youngImpactAr,
      makeFranchise({ franchiseId: 'csk', shortName: 'CSK' }),
      lot
    );
    expect(pbksDecision.valuation.maxWillingnessInr).toBeGreaterThan(
      cskDecision.valuation.maxWillingnessInr
    );

    // Hard limits always beat personality aggression (e.g. OVERSEAS_LIMIT or INSUFFICIENT_PURSE)
    const overseasCapPbks = decideAiAction(
      { ...spinner, isOverseas: true },
      makeFranchise({ franchiseId: 'pbks', shortName: 'PBKS', overseasCount: 8 }),
      lot
    );
    expect(overseasCapPbks.action).toBe('PASS');
    expect(overseasCapPbks.eligibility.reasonCode).toBe('OVERSEAS_LIMIT');
  });

  it('implements Easy, Medium, and Hard difficulty as strategic sophistication & reserve precision without rule advantages', () => {
    const easyCfg = getAiConfigForDifficulty('easy');
    const medCfg = getAiConfigForDifficulty('medium');
    const hardCfg = getAiConfigForDifficulty('hard');

    // Equal fairness boundaries across difficulties
    expect(easyCfg.maxSquadSize).toBe(25);
    expect(medCfg.maxSquadSize).toBe(25);
    expect(hardCfg.maxSquadSize).toBe(25);
    expect(easyCfg.maxOverseas).toBe(8);
    expect(hardCfg.maxOverseas).toBe(8);

    // Sophistication scales from Easy -> Medium -> Hard
    expect(hardCfg.evaluationPrecision).toBeGreaterThan(medCfg.evaluationPrecision);
    expect(medCfg.evaluationPrecision).toBeGreaterThan(easyCfg.evaluationPrecision);
    expect(hardCfg.squadPlanningHorizon).toBeGreaterThan(easyCfg.squadPlanningHorizon);
    expect(hardCfg.scarcityAwareness).toBeGreaterThan(easyCfg.scarcityAwareness);
    expect(hardCfg.budgetReserveAccuracy).toBeGreaterThan(easyCfg.budgetReserveAccuracy);
    expect(hardCfg.alternativeConsideration).toBeGreaterThan(easyCfg.alternativeConsideration);
    expect(hardCfg.decisionNoiseBand).toBe(0);

    // Reserve protection test: Hard preserves larger reserve for unfilled critical roles
    const needySquad = SquadAnalysisService.analyzeSquad(
      makeFranchise({
        franchiseId: 'gt',
        playersPurchased: 8,
        remainingSquadSlots: 17,
        remainingPurseInr: 18 * INR_PER_CRORE,
      })
    );
    const easyBudget = BudgetPlanningService.planBudget(needySquad, easyCfg);
    const hardBudget = BudgetPlanningService.planBudget(needySquad, hardCfg);
    expect(hardBudget.protectedReserveInr).toBeGreaterThan(
      easyBudget.protectedReserveInr
    );

    // Abundant alternatives test: Hard trims valuation on redundant/non-scarce depth so it can pass & wait
    const abundantBatter = makePlayer({
      playerId: '30000000-0000-0000-0000-000000000012',
      fullName: 'Depth Top-Order Batter',
      primaryRole: 'Batter',
      bowlingStyle: null,
      basePriceCrores: 1.0,
      basePriceInr: 10_000_000,
      stats: null,
    });
    const abundantPool = PlayerScarcityService.summarizeRemainingPool(
      Array.from({ length: 22 }, (_, i) => ({
        playerId: `bat-${i}`,
        primaryRole: 'Batter' as const,
        bowlingStyle: null,
        isOverseas: false,
        isCapped: true,
      }))
    );
    const richTeamAlreadyHasBatters = makeFranchise({
      franchiseId: 'csk',
      shortName: 'CSK',
      difficulty: 'hard',
      playersPurchased: 6,
      remainingSquadSlots: 19,
      remainingPurseInr: 45 * INR_PER_CRORE,
      purchasedPlayers: [
        { playerId: 'b1', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 60_000_000 },
        { playerId: 'b2', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 60_000_000 },
        { playerId: 'b3', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 50_000_000 },
        { playerId: 'b4', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 50_000_000 },
        { playerId: 'b5', primaryRole: 'Batter', bowlingStyle: null, isOverseas: false, isCapped: true, priceInr: 50_000_000 },
        { playerId: 'p1', primaryRole: 'Bowler', bowlingStyle: 'Right-arm fast', isOverseas: false, isCapped: true, priceInr: 80_000_000 },
      ],
    });
    const priceyLot = {
      currentBidCrores: 2.25,
      currentBidInr: 22_500_000,
      leadingFranchiseId: 'mi',
      passedFranchiseIds: [],
      nextValidBidCrores: 2.5,
      nextValidBidInr: 25_000_000,
    };
    const hardPass = decideAiAction(abundantBatter, richTeamAlreadyHasBatters, priceyLot, undefined, {
      remainingPool: abundantPool,
    });
    expect(hardPass.action).toBe('PASS');
    expect(hardPass.explanation.reasons.join(' ')).toContain('alternatives');

    // Response delay style stays clamped within authoritative deadline
    const nowMs = Date.now();
    const bounded = computeAiResponseSchedule('easy', {
      nowMs,
      timerExpiresAtMs: nowMs + 1400,
      franchiseId: 'csk',
    });
    expect(bounded.delayMs).toBeLessThanOrEqual(600);
  });

  it('persists Phase 4 personality & difficulty analytics on DB activity log, survives reload, and isolates multiplayer', async () => {
    const solo = await createSinglePlayerSession({
      franchiseId: 'mi',
      aiOpponentCount: 5,
      difficulty: 'hard',
      playerName: 'Boss',
      rulesAcknowledged: true,
    });

    const turn = await processPendingAiTurnInSession(solo.room.id, {
      forceImmediate: true,
    });
    expect(turn.ok).toBe(true);
    if (!turn.ok) throw new Error(turn.error);

    const logs = await db
      .select()
      .from(auctionActivityLog)
      .where(eq(auctionActivityLog.auctionSessionId, solo.session.id));
    const aiMetaLog = logs.find((l) => l.isAi && l.metadata !== null);
    expect(aiMetaLog?.metadata?.personalityId).toBeDefined();
    expect(aiMetaLog?.metadata?.personalityVersion).toBe('personality-v1');
    expect(aiMetaLog?.metadata?.evaluationVersion).toBe('cricket-eval-v2');
    expect(aiMetaLog?.metadata?.difficulty).toBe('hard');
    expect(aiMetaLog?.metadata?.budgetReserveCrores).toBeTypeOf('number');

    // Reload session from DB confirms difficulty persists cleanly
    const reloaded = await getAuctionSessionByRoomId(solo.room.id);
    expect(reloaded?.aiDifficulty).toBe('hard');
    expect(
      reloaded?.franchises.filter((f) => f.isAi).every((f) => f.aiDifficulty === 'hard')
    ).toBe(true);

    // Multiplayer sanity check
    const host = await createRoom({
      hostName: 'MpHost4',
      roomName: 'MpRoom4',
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
      displayName: 'MpGuest4',
      franchiseId: 'csk',
    });
    await selectFranchise(host.room.id, guest.participantId, 'csk');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);
    await startAuction(host.room.id, host.participantId, { initialSetCode: 'A' });
    const mpSnap = await getAuctionSessionByRoomId(host.room.id);
    expect(mpSnap?.aiDifficulty).toBeNull();
    expect(mpSnap?.soloInsight).toBeNull();
  });

  it(
    'simulates auctions across varied human franchises, opponent counts, difficulties, and starting sets with valid non-identical strategies',
    async () => {
      const scenarios = [
        { franchiseId: 'csk', aiOpponentCount: 3 as const, difficulty: 'easy' as const, initialSetCode: 'A' },
        { franchiseId: 'rr', aiOpponentCount: 5 as const, difficulty: 'medium' as const, initialSetCode: 'C' },
        { franchiseId: 'srh', aiOpponentCount: 9 as const, difficulty: 'hard' as const, initialSetCode: 'A' },
      ];

      for (const s of scenarios) {
        const created = await createSinglePlayerSession({
          franchiseId: s.franchiseId,
          aiOpponentCount: s.aiOpponentCount,
          difficulty: s.difficulty,
          playerName: `Sim-${s.franchiseId}`,
          rulesAcknowledged: true,
          initialSetCode: s.initialSetCode,
        });

        let snap = created.session;
        for (let lot = 0; lot < 5; lot++) {
          if (snap.status === 'completed') break;
          if (snap.status === 'set_completed') {
            const adv = await advanceNextPlayerInSession(
              created.room.id,
              created.participantId
            );
            if (!adv.ok) break;
            snap = adv.session;
          }

          let guard = 0;
          while (snap.status === 'active' && guard < 18) {
            const res = await processPendingAiTurnInSession(created.room.id, {
              forceImmediate: true,
            });
            expect(res.ok).toBe(true);
            if (!res.ok) break;
            snap = res.session;
            if (!res.acted) break;
            guard += 1;
          }

          if (snap.status === 'active') {
            const res = await resolveCurrentLotInSession(created.room.id);
            expect(res.ok).toBe(true);
            if (res.ok) snap = res.session;
          }

          if (
            snap.status === 'paused' ||
            snap.currentPlayer?.status === 'sold' ||
            snap.currentPlayer?.status === 'unsold'
          ) {
            const adv = await advanceNextPlayerInSession(
              created.room.id,
              created.participantId
            );
            if (adv.ok) snap = adv.session;
          }
        }

        // Strict fairness & purse accounting across all franchises
        const totalPurseInr = snap.franchises.reduce(
          (sum, f) => sum + f.remainingPurseInr + f.spentInr,
          0
        );
        expect(totalPurseInr).toBe((1 + s.aiOpponentCount) * 100 * INR_PER_CRORE);
        for (const f of snap.franchises) {
          expect(f.remainingPurseInr).toBeGreaterThanOrEqual(0);
          expect(f.playersPurchased).toBeLessThanOrEqual(snap.maxSquadSize);
        }
      }
    },
    30_000
  );
});
