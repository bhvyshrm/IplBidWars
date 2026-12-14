import { INR_PER_LAKH } from '@/lib/auction-rules';
import type { PlayerAuctionTier } from '@/db/schema';
import type {
  AiDecisionConfig,
  BudgetPlanResult,
  FranchisePersonalityProfile,
  SquadCompositionAnalysis,
} from '@/lib/ai/ai-types';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { getFranchisePersonality } from '@/lib/ai/franchise-personalities';

/**
 * BudgetPlanningService: performs reserve, spendable budget, and per-lot allocation
 * planning strictly in integer INR, combining difficulty discipline with franchise personality.
 */
export const BudgetPlanningService = {
  planBudget(
    squad: SquadCompositionAnalysis,
    configInput?: Partial<AiDecisionConfig>,
    personalityInput?: FranchisePersonalityProfile,
    options?: {
      auctionTier?: PlayerAuctionTier;
      isSignatureTarget?: boolean;
    }
  ): BudgetPlanResult {
    const config = getAiConfigForDifficulty('medium', configInput);
    const personality =
      personalityInput ?? getFranchisePersonality(squad.franchiseId);

    const remainingPurseInr = Math.max(0, Math.trunc(squad.remainingPurseInr));
    const remainingSlots = Math.max(0, squad.remainingSlots);
    const requiredSlotsToMin = Math.max(0, config.minSquadSize - squad.totalPlayers);

    // Reserve enough funds for every remaining required slot AFTER buying 1 player now.
    // Even aggressive personalities preserve mandatory minimum-slot reserves; difficulty
    // controls how accurately extra critical-role buffers are protected.
    const requiredSlotsAfterPurchase = Math.max(0, requiredSlotsToMin - 1);
    const conservatismAdjustLakhs = Math.round(
      (personality.budgetConservatism - 50) * 0.16 * config.budgetReserveAccuracy
    );
    const effectivePerSlotLakhs = Math.max(
      35,
      Math.round(config.reserveBudgetPerRequiredSlotLakhs) + conservatismAdjustLakhs
    );
    const perSlotReserveInr = effectivePerSlotLakhs * INR_PER_LAKH;

    let protectedReserveInr = requiredSlotsAfterPurchase * perSlotReserveInr;

    const unfilledCriticalRoles =
      (squad.missingWicketkeeper ? 1 : 0) +
      (squad.missingSpinOption ? 1 : 0) +
      (squad.missingPaceOption ? 1 : 0);
    if (unfilledCriticalRoles > 0 && requiredSlotsAfterPurchase > 0) {
      // Easy (budgetReserveAccuracy=0.5) under-reserves critical role buffers;
      // Hard (1.0) + conservative personalities reserve full buffers.
      const bufferPerRoleLakhs = Math.round(
        25 * config.budgetReserveAccuracy * (0.8 + personality.budgetConservatism / 250)
      );
      protectedReserveInr += Math.min(
        unfilledCriticalRoles * bufferPerRoleLakhs * INR_PER_LAKH,
        Math.floor(remainingPurseInr * 0.12)
      );
    }

    const canCompleteMinSquad =
      remainingPurseInr >= requiredSlotsToMin * perSlotReserveInr;
    const spendableBudgetInr = Math.max(0, remainingPurseInr - protectedReserveInr);

    const avgPerRequiredSlot =
      requiredSlotsToMin > 0
        ? Math.floor(remainingPurseInr / requiredSlotsToMin)
        : remainingPurseInr;

    let pursePressure: BudgetPlanResult['pursePressure'] = 'low';
    if (requiredSlotsToMin > 0 && avgPerRequiredSlot < 85 * INR_PER_LAKH) {
      pursePressure = 'critical';
    } else if (
      requiredSlotsToMin > 0 &&
      avgPerRequiredSlot < 200 * INR_PER_LAKH
    ) {
      pursePressure = 'high';
    } else if (remainingPurseInr < Math.floor(squad.initialPurseInr * 0.55)) {
      pursePressure = 'moderate';
    }

    // Soft per-player allocation ceiling:
    // - Signature / Marquee stars unlock higher early budget share
    // - Regular/Emerging picks stay disciplined early so franchises conserve purse for Marquee stars
    // - Conservative franchises smooth spend across slots
    let baseEarlyPct =
      requiredSlotsToMin >= 10
        ? 22
        : requiredSlotsToMin >= 5
        ? 30
        : requiredSlotsToMin >= 2
        ? 45
        : 100;

    if (options?.auctionTier === 'MARQUEE') {
      baseEarlyPct = options.isSignatureTarget
        ? requiredSlotsToMin >= 10
          ? 34
          : requiredSlotsToMin >= 5
          ? 42
          : requiredSlotsToMin >= 2
          ? 56
          : 100
        : requiredSlotsToMin >= 10
        ? 28
        : requiredSlotsToMin >= 5
        ? 36
        : requiredSlotsToMin >= 2
        ? 50
        : 100;
    } else if (
      (options?.auctionTier === 'REGULAR' || options?.auctionTier === 'EMERGING') &&
      requiredSlotsToMin >= 10
    ) {
      baseEarlyPct = 15;
    }

    const aggressionDelta = Math.round((personality.aggression - 55) * 0.14);
    const conservatismDelta = Math.round((personality.budgetConservatism - 55) * 0.12);
    const difficultyLooseness =
      config.difficulty === 'easy' ? 7 : config.difficulty === 'hard' ? -2 : 0;

    const maxPct = options?.auctionTier === 'MARQUEE' ? 68 : 60;
    const adjustedEarlyPct =
      requiredSlotsToMin <= 1
        ? 100
        : Math.max(
            12,
            Math.min(maxPct, baseEarlyPct + aggressionDelta - conservatismDelta + difficultyLooseness)
          );

    const recommendedMaxForPlayerInr = Math.min(
      spendableBudgetInr,
      Math.max(
        Math.min(spendableBudgetInr, 50 * INR_PER_LAKH),
        Math.floor((spendableBudgetInr * adjustedEarlyPct) / 100)
      )
    );

    return {
      remainingPurseInr,
      remainingSlots,
      requiredSlotsToMin,
      protectedReserveInr,
      spendableBudgetInr,
      maxAffordableForLotInr: spendableBudgetInr,
      recommendedMaxForPlayerInr,
      canCompleteMinSquad,
      pursePressure,
    };
  },
};
