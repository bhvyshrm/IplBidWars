import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { players, type AiDifficulty } from '@/db/schema';
import {
  calculateNextValidBid,
  croresToInr,
  DEFAULT_MAX_SQUAD_SIZE,
  DEFAULT_MIN_SQUAD_SIZE,
  fisherYatesShuffle,
  INITIAL_PURSE_INR,
  INR_PER_CRORE,
  MAIN_SET_CODES,
  MARQUEE_SET_CODE,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import { FRANCHISE_CATALOG } from '@/lib/franchises';
import { decideAiAction } from '@/lib/ai/decision-engine';
import { pickNextEligibleAiFranchise } from '@/lib/ai/ai-scheduler';
import { generateSessionAiStrategyState } from '@/lib/ai/session-strategy';
import { PlayerScarcityService } from '@/lib/ai/player-scarcity-service';
import type { AiPublicPlayerView, PurchasedPlayerDetail } from '@/lib/ai/ai-types';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  advanceNextPlayerInSession,
  enterSetInSession,
  passLotInSession,
  resolveCurrentLotInSession,
} from '@/lib/services/auction-service';
import { getSetDetailByCode } from '@/lib/services/set-service';

interface SimFranchiseState {
  franchiseId: string;
  shortName: string;
  remainingPurseInr: number;
  initialPurseInr: number;
  playersPurchased: number;
  remainingSquadSlots: number;
  overseasCount: number;
  purchasedPlayers: PurchasedPlayerDetail[];
  spentByTier: Record<'MARQUEE' | 'PREMIUM' | 'REGULAR' | 'EMERGING', number>;
}

function deterministicSeededInt(seedState: { v: number }, maxExclusive: number): number {
  seedState.v = (seedState.v * 1664525 + 1013904223) >>> 0;
  return seedState.v % maxExclusive;
}

function runSimulatedFullAuction(params: {
  catalog: AiPublicPlayerView[];
  simulationIndex: number;
  difficulty: AiDifficulty;
}) {
  const { catalog, simulationIndex, difficulty } = params;
  const rng = { v: 100_003 + simulationIndex * 7919 };

  const marquee = fisherYatesShuffle(
    catalog.filter((p) => p.auctionTier === 'MARQUEE'),
    (m) => deterministicSeededInt(rng, m)
  );
  const marqueeIds = new Set(marquee.map((p) => p.playerId));

  const mainSetsOrdered: AiPublicPlayerView[] = [];
  for (const setCode of MAIN_SET_CODES) {
    const inSet = catalog.filter(
      (p) => p.setCode === setCode && !marqueeIds.has(p.playerId)
    );
    mainSetsOrdered.push(
      ...fisherYatesShuffle(inSet, (m) => deterministicSeededInt(rng, m))
    );
  }
  const orderedLotPool = [...marquee, ...mainSetsOrdered];

  const franchiseIds = FRANCHISE_CATALOG.map((f) => f.id);
  const strategyState = generateSessionAiStrategyState({
    sessionSeedKey: `sim-100-${simulationIndex}`,
    seed: 9001 + simulationIndex * 313,
    franchiseIds,
    players: orderedLotPool.map((p) => ({
      playerId: p.playerId,
      fullName: p.fullName,
      primaryRole: p.primaryRole,
      isOverseas: p.isOverseas,
      basePriceCrores: p.basePriceCrores,
      auctionTier: p.auctionTier,
      playerRating: p.playerRating,
    })),
  });

  const franchises = new Map<string, SimFranchiseState>();
  for (const meta of FRANCHISE_CATALOG) {
    franchises.set(meta.id, {
      franchiseId: meta.id,
      shortName: meta.shortName,
      remainingPurseInr: INITIAL_PURSE_INR,
      initialPurseInr: INITIAL_PURSE_INR,
      playersPurchased: 0,
      remainingSquadSlots: DEFAULT_MAX_SQUAD_SIZE,
      overseasCount: 0,
      purchasedPlayers: [],
      spentByTier: { MARQUEE: 0, PREMIUM: 0, REGULAR: 0, EMERGING: 0 },
    });
  }

  const remainingEntries = orderedLotPool.map((p) => ({
    playerId: p.playerId,
    primaryRole: p.primaryRole,
    bowlingStyle: p.bowlingStyle ?? null,
    isOverseas: p.isOverseas,
    isCapped: p.isCapped,
  }));

  const soldPlayerIds = new Set<string>();
  const lotOutcomes = new Map<
    string,
    { name: string; tier: string; basePrice: number; sold: boolean; priceCrores: number; winnerId: string | null; bidderCount: number }
  >();
  let illegalBidAfterLimit = false;
  let duplicatePurchaseDetected = false;
  let negativePurseDetected = false;

  for (let lotIdx = 0; lotIdx < orderedLotPool.length; lotIdx++) {
    const player = orderedLotPool[lotIdx];
    const remainingPool = PlayerScarcityService.summarizeRemainingPool(
      remainingEntries.slice(lotIdx)
    );

    let currentBidCrores: number | null = null;
    let currentBidInr: number | null = null;
    let leadingFranchiseId: string | null = null;
    const passedFranchiseIds: string[] = [];
    const biddersInLot = new Set<string>();
    let afterFranchiseId: string | null = null;
    let bidCountInLot = 0;
    let guardSteps = 0;

    while (guardSteps < 400) {
      guardSteps++;

      // Rotate slightly by simulation index so no single team permanently anchors index 0
      const allList = Array.from(franchises.values());
      const picked = pickNextEligibleAiFranchise(
        allList.map((f) => ({
          franchiseId: f.franchiseId,
          isAi: true,
          participantStatus: 'active',
          remainingSquadSlots: f.remainingSquadSlots,
          overseasCount: f.overseasCount,
        })),
        {
          leadingFranchiseId,
          passedFranchiseIds,
          afterFranchiseId:
            afterFranchiseId ??
            franchiseIds[(simulationIndex + lotIdx) % franchiseIds.length],
          isOverseasPlayer: player.isOverseas,
          maxOverseas: MAX_OVERSEAS_PLAYERS,
          currentBidCrores,
          expectedValueCrores: player.expectedAuctionValue,
          lotSeed: `sim-${simulationIndex}:lot-${lotIdx}`,
        }
      );

      if (!picked) {
        break;
      }

      const fState = franchises.get(picked.franchiseId)!;
      if (
        fState.remainingSquadSlots <= 0 ||
        (player.isOverseas && fState.overseasCount >= MAX_OVERSEAS_PLAYERS)
      ) {
        illegalBidAfterLimit = true;
        break;
      }

      const nextValidBidCrores = calculateNextValidBid(
        currentBidCrores,
        player.basePriceCrores
      );
      const nextValidBidInr = croresToInr(nextValidBidCrores);

      const decision = decideAiAction(
        player,
        {
          franchiseId: fState.franchiseId,
          shortName: fState.shortName,
          participantId: `sim-p-${fState.franchiseId}`,
          aiIdentifier: `sim-ai-${fState.franchiseId}`,
          difficulty,
          participantStatus: 'active',
          remainingPurseInr: fState.remainingPurseInr,
          initialPurseInr: fState.initialPurseInr,
          playersPurchased: fState.playersPurchased,
          remainingSquadSlots: fState.remainingSquadSlots,
          overseasCount: fState.overseasCount,
          purchasedPlayers: fState.purchasedPlayers,
          sessionStrategy: strategyState.franchises[fState.franchiseId],
        },
        {
          currentBidCrores,
          currentBidInr,
          leadingFranchiseId,
          passedFranchiseIds,
          nextValidBidCrores,
          nextValidBidInr,
          activeCompetitorCount: Array.from(biddersInLot).filter(
            (id) => !passedFranchiseIds.includes(id)
          ).length,
          biddersInLot: Array.from(biddersInLot),
          bidCountInLot,
          sessionId: `sim-100-${simulationIndex}`,
          sessionStrategyState: strategyState,
        },
        {
          minSquadSize: DEFAULT_MIN_SQUAD_SIZE,
          maxSquadSize: DEFAULT_MAX_SQUAD_SIZE,
        },
        { remainingPool }
      );

      afterFranchiseId = fState.franchiseId;

      if (decision.action === 'BID') {
        if (
          fState.remainingPurseInr < nextValidBidInr ||
          fState.playersPurchased >= DEFAULT_MAX_SQUAD_SIZE ||
          leadingFranchiseId === fState.franchiseId
        ) {
          illegalBidAfterLimit = true;
          passedFranchiseIds.push(fState.franchiseId);
          continue;
        }
        currentBidCrores = nextValidBidCrores;
        currentBidInr = nextValidBidInr;
        leadingFranchiseId = fState.franchiseId;
        biddersInLot.add(fState.franchiseId);
        bidCountInLot++;
      } else {
        passedFranchiseIds.push(fState.franchiseId);
      }

      // Check if all other eligible non-leading teams have passed
      const anotherActive = pickNextEligibleAiFranchise(
        allList.map((f) => ({
          franchiseId: f.franchiseId,
          isAi: true,
          participantStatus: 'active',
          remainingSquadSlots: f.remainingSquadSlots,
          overseasCount: f.overseasCount,
        })),
        {
          leadingFranchiseId,
          passedFranchiseIds,
          afterFranchiseId,
          isOverseasPlayer: player.isOverseas,
          maxOverseas: MAX_OVERSEAS_PLAYERS,
        }
      );
      if (!anotherActive && leadingFranchiseId) {
        break;
      }
    }

    if (guardSteps >= 400) {
      throw new Error(`Simulation #${simulationIndex} got stuck on lot ${player.fullName}`);
    }

    if (leadingFranchiseId && currentBidInr !== null && currentBidCrores !== null) {
      if (soldPlayerIds.has(player.playerId)) {
        duplicatePurchaseDetected = true;
      }
      soldPlayerIds.add(player.playerId);

      const winner = franchises.get(leadingFranchiseId)!;
      winner.remainingPurseInr -= currentBidInr;
      if (winner.remainingPurseInr < 0) {
        negativePurseDetected = true;
      }
      winner.playersPurchased += 1;
      winner.remainingSquadSlots -= 1;
      if (player.isOverseas) {
        winner.overseasCount += 1;
      }
      winner.purchasedPlayers.push({
        playerId: player.playerId,
        primaryRole: player.primaryRole,
        bowlingStyle: player.bowlingStyle ?? null,
        isOverseas: player.isOverseas,
        isCapped: player.isCapped,
        priceInr: currentBidInr,
      });
      const tier = player.auctionTier ?? 'REGULAR';
      winner.spentByTier[tier] += currentBidCrores;

      lotOutcomes.set(player.fullName, {
        name: player.fullName,
        tier,
        basePrice: player.basePriceCrores,
        sold: true,
        priceCrores: currentBidCrores,
        winnerId: leadingFranchiseId,
        bidderCount: biddersInLot.size,
      });
    } else {
      lotOutcomes.set(player.fullName, {
        name: player.fullName,
        tier: player.auctionTier ?? 'REGULAR',
        basePrice: player.basePriceCrores,
        sold: false,
        priceCrores: 0,
        winnerId: null,
        bidderCount: 0,
      });
    }

    // Stop early only if every single team reached 25 players
    if (Array.from(franchises.values()).every((f) => f.remainingSquadSlots <= 0)) {
      break;
    }
  }

  return {
    franchises: Array.from(franchises.values()),
    lotOutcomes,
    illegalBidAfterLimit,
    duplicatePurchaseDetected,
    negativePurseDetected,
  };
}

describe('Elite Marquee System & 100 Full 10-Franchise Realistic Auction Simulations', () => {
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

  it('verifies 36 Marquee Players classification, MQ opening round, zero duplicates, and server-side televised commentary', async () => {
    const allPlayers = await db.select().from(players);
    expect(allPlayers).toHaveLength(300);

    const marqueePlayers = allPlayers.filter((p) => p.auctionTier === 'MARQUEE');
    expect(marqueePlayers).toHaveLength(36);
    expect(marqueePlayers.some((p) => p.fullName === 'Jasprit Bumrah')).toBe(true);
    expect(marqueePlayers.some((p) => p.fullName === 'Virat Kohli')).toBe(true);
    expect(marqueePlayers.some((p) => p.fullName === 'Varun Chakaravarthy')).toBe(true);
    // Absent players never silently inserted
    expect(allPlayers.some((p) => p.fullName === 'Glenn Maxwell')).toBe(false);
    expect(allPlayers.some((p) => p.fullName === 'Andre Russell')).toBe(false);

    const bumrah = marqueePlayers.find((p) => p.fullName === 'Jasprit Bumrah')!;
    expect(Number(bumrah.minimumCompetitiveValue)).toBeGreaterThanOrEqual(20);
    expect(Number(bumrah.maximumCompetitiveValue)).toBeGreaterThanOrEqual(24);
    // Original set assignments preserved
    expect(bumrah.setCode).toBe('C');

    // Create a single-player session -> opens cleanly in Set MQ (Marquee Players)
    const created = await createSinglePlayerSession({
      playerName: 'AuctionDirector',
      franchiseId: 'csk',
      aiOpponentCount: 5,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });

    expect(created.session.currentSetCode).toBe(MARQUEE_SET_CODE);
    expect(created.session.totalPlayers).toBe(300);
    expect(
      new Set(created.session.players.map((p) => p.playerId)).size
    ).toBe(300);
    expect(created.session.currentPlayer?.auctionTier).toBe('MARQUEE');

    // Verify Set MQ detail route returns all 36 Marquee Players cleanly
    const mqDetail = await getSetDetailByCode('MQ', { roomCode: created.room.code });
    expect(mqDetail.set.code).toBe('MQ');
    expect(mqDetail.players).toHaveLength(36);

    // Run one AI turn to verify server commentary & strategy metadata
    const tick1 = await processPendingAiTurnInSession(created.room.id, {
      forceImmediate: true,
    });
    expect(tick1.ok).toBe(true);
    if (tick1.ok) {
      const bidAct = tick1.session.activity.find((a) => a.type === 'BID');
      if (bidAct) {
        expect(bidAct.message.length).toBeGreaterThan(10);
      }
    }

    // Complete first marquee lot & advance -> test Set A exclusion of already-auctioned Set A marquee player
    const firstLotPlayerId = created.session.currentPlayer!.playerId;
    const res1 = await resolveCurrentLotInSession(created.room.id);
    expect(res1.ok).toBe(true);

    // Jump to Set A -> must never select `firstLotPlayerId` again if it belonged to Set A
    const enterA = await enterSetInSession(created.room.id, created.participantId, 'A');
    expect(enterA.ok).toBe(true);
    if (enterA.ok) {
      expect(enterA.session.currentPlayer?.playerId).not.toBe(firstLotPlayerId);
      // Human pass + resolve to verify normal advanceNextPlayer continues cleanly
      await passLotInSession(created.room.id, created.participantId);
      await resolveCurrentLotInSession(created.room.id);
      const adv = await advanceNextPlayerInSession(created.room.id, created.participantId);
      expect(adv.ok).toBe(true);
    }
  }, 30_000);

  it('runs 100 complete 10-franchise simulated auctions validating elite prices, winning diversity, strategies, and strict IPL financial/squad constraints', async () => {
    const dbRows = await db.select().from(players);
    const catalog: AiPublicPlayerView[] = dbRows.map((row) => ({
      playerId: row.id,
      playerCode: row.playerCode,
      fullName: row.fullName,
      setCode: row.setCode,
      playerTier: row.playerTier,
      nationality: row.nationality,
      priceTier: row.priceTier,
      primaryRole: row.primaryRole,
      battingStyle: row.battingStyle,
      bowlingStyle: row.bowlingStyle,
      isCapped: row.isCapped,
      isOverseas: row.isOverseas,
      age: row.age,
      basePriceCrores: Number(row.basePrice),
      basePriceInr: row.basePriceInr,
      stats: row.stats,
      auctionTier: row.auctionTier,
      playerRating: row.playerRating,
      reputationScore: row.reputationScore,
      battingImpact: row.battingImpact,
      bowlingImpact: row.bowlingImpact,
      allRoundValue: row.allRoundValue,
      consistencyScore: row.consistencyScore,
      roleScarcity: row.roleScarcity,
      expectedAuctionValue: Number(row.expectedAuctionValue),
      minimumCompetitiveValue: Number(row.minimumCompetitiveValue),
      maximumCompetitiveValue: Number(row.maximumCompetitiveValue),
    }));

    const bumrahPrices: number[] = [];
    const bumrahWinners = new Set<string>();
    const viratPrices: number[] = [];
    const viratWinners = new Set<string>();
    const rohitPrices: number[] = [];
    const rohitWinners = new Set<string>();
    const pantPrices: number[] = [];
    const hardikPrices: number[] = [];
    const rashidPrices: number[] = [];

    let marqueeBelowCeilingCount = 0;
    let marqueeTotalSold = 0;
    let marqueeUnsoldCount = 0;

    const franchiseMarqueeSpendTotals: Record<string, number> = {};
    const franchiseTotalSpend: Record<string, number> = {};
    for (const meta of FRANCHISE_CATALOG) {
      franchiseMarqueeSpendTotals[meta.id] = 0;
      franchiseTotalSpend[meta.id] = 0;
    }

    const totalSimulations = 100;
    for (let i = 0; i < totalSimulations; i++) {
      // Predominantly medium/hard competitive mix like real user sessions
      const difficulty: AiDifficulty =
        i % 5 === 0 ? 'hard' : i % 7 === 0 ? 'easy' : 'medium';
      const sim = runSimulatedFullAuction({
        catalog,
        simulationIndex: i,
        difficulty,
      });

      expect(sim.illegalBidAfterLimit).toBe(false);
      expect(sim.duplicatePurchaseDetected).toBe(false);
      expect(sim.negativePurseDetected).toBe(false);

      const globalSeen = new Set<string>();
      for (const f of sim.franchises) {
        expect(f.remainingPurseInr).toBeGreaterThanOrEqual(0);
        expect(f.playersPurchased).toBeLessThanOrEqual(DEFAULT_MAX_SQUAD_SIZE);
        expect(f.playersPurchased).toBeGreaterThanOrEqual(DEFAULT_MIN_SQUAD_SIZE);
        expect(f.overseasCount).toBeLessThanOrEqual(MAX_OVERSEAS_PLAYERS);
        for (const p of f.purchasedPlayers) {
          expect(globalSeen.has(p.playerId)).toBe(false);
          globalSeen.add(p.playerId);
        }
        franchiseMarqueeSpendTotals[f.franchiseId] += f.spentByTier.MARQUEE;
        franchiseTotalSpend[f.franchiseId] +=
          (f.initialPurseInr - f.remainingPurseInr) / INR_PER_CRORE;
      }

      const bumrah = sim.lotOutcomes.get('Jasprit Bumrah')!;
      expect(bumrah.sold).toBe(true);
      bumrahPrices.push(bumrah.priceCrores);
      if (bumrah.winnerId) bumrahWinners.add(bumrah.winnerId);

      const virat = sim.lotOutcomes.get('Virat Kohli')!;
      expect(virat.sold).toBe(true);
      viratPrices.push(virat.priceCrores);
      if (virat.winnerId) viratWinners.add(virat.winnerId);

      const rohit = sim.lotOutcomes.get('Rohit Sharma')!;
      if (rohit.sold) rohitPrices.push(rohit.priceCrores);
      if (rohit.winnerId) rohitWinners.add(rohit.winnerId);

      const pant = sim.lotOutcomes.get('Rishabh Pant')!;
      if (pant.sold) pantPrices.push(pant.priceCrores);
      const hardik = sim.lotOutcomes.get('Hardik Pandya')!;
      if (hardik.sold) hardikPrices.push(hardik.priceCrores);
      const rashid = sim.lotOutcomes.get('Rashid Khan')!;
      if (rashid.sold) rashidPrices.push(rashid.priceCrores);

      for (const outcome of sim.lotOutcomes.values()) {
        if (outcome.tier === 'MARQUEE') {
          if (outcome.sold) {
            marqueeTotalSold++;
            if (outcome.priceCrores < 20) {
              marqueeBelowCeilingCount++;
            }
          } else {
            marqueeUnsoldCount++;
          }
        }
      }
    }

    const avg = (arr: number[]) =>
      Number((arr.reduce((a, b) => a + b, 0) / Math.max(1, arr.length)).toFixed(2));
    const max = (arr: number[]) => Math.max(...arr);
    const min = (arr: number[]) => Math.min(...arr);

    const bumrahAbove20Count = bumrahPrices.filter((p) => p > 20).length;
    const viratAbove10Count = viratPrices.filter((p) => p > 10).length;
    const rohitAbove10Count = rohitPrices.filter((p) => p > 10).length;

    const avgMarqueeSpendPerFranchise = Object.fromEntries(
      Object.entries(franchiseMarqueeSpendTotals).map(([id, total]) => [
        id,
        Number((total / totalSimulations).toFixed(2)),
      ])
    );

    console.info(
      '[100-SIM-REPORT]',
      JSON.stringify({
        bumrah: {
          avg: avg(bumrahPrices),
          min: min(bumrahPrices),
          max: max(bumrahPrices),
          above20Count: bumrahAbove20Count,
          distinctWinners: bumrahWinners.size,
        },
        virat: {
          avg: avg(viratPrices),
          min: min(viratPrices),
          max: max(viratPrices),
          above10Count: viratAbove10Count,
          distinctWinners: viratWinners.size,
        },
        rohit: {
          avg: avg(rohitPrices),
          min: min(rohitPrices),
          max: max(rohitPrices),
          above10Count: rohitAbove10Count,
          distinctWinners: rohitWinners.size,
        },
        pantAvg: avg(pantPrices),
        hardikAvg: avg(hardikPrices),
        rashidAvg: avg(rashidPrices),
        marqueeTotalSold,
        marqueeUnsoldCount,
        avgMarqueeSpendPerFranchise,
      })
    );

    // Assertions verifying realistic market behavior & diversity
    expect(bumrahAbove20Count).toBeGreaterThanOrEqual(45);
    expect(max(bumrahPrices)).toBeGreaterThanOrEqual(21);
    expect(bumrahWinners.size).toBeGreaterThanOrEqual(4);

    expect(viratAbove10Count).toBeGreaterThanOrEqual(90);
    expect(viratWinners.size).toBeGreaterThanOrEqual(4);

    expect(rohitAbove10Count).toBeGreaterThanOrEqual(80);
    expect(rohitWinners.size).toBeGreaterThanOrEqual(4);

    // Marquee distribution shows real variance — not all marquee players sell for max price
    expect(marqueeBelowCeilingCount).toBeGreaterThan(marqueeTotalSold * 0.7);
    expect(avg(bumrahPrices)).toBeGreaterThan(avg(rohitPrices));

    // Strategies differ meaningfully across aggressive vs value franchises
    const marqueeVals = Object.values(avgMarqueeSpendPerFranchise);
    expect(Math.max(...marqueeVals) - Math.min(...marqueeVals)).toBeGreaterThan(5);
  }, 120_000);
});
