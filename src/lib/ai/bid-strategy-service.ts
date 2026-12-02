import { checkAiBidEligibility } from '@/lib/ai/bid-eligibility';
import type {
  AiDecisionConfig,
  AiEligibilityResult,
  AiFranchiseContext,
  AiLotContext,
  AiPlayerEvaluation,
  AiPublicPlayerView,
  BudgetPlanResult,
  FranchisePlayerValuation,
  PlayerEvaluationResult,
  PlayerScarcityAnalysis,
  SquadCompositionAnalysis,
} from '@/lib/ai/ai-types';

export interface StrategyEvaluationOutput {
  action: 'BID' | 'PASS';
  eligibility: AiEligibilityResult;
  legacyEvaluation: AiPlayerEvaluation;
}

/**
 * BidStrategyService: combines strict hard eligibility rules with Phase 3 tactical
 * checks (reserve protection, role saturation avoidance, and max willingness discipline).
 */
export const BidStrategyService = {
  evaluateBidStrategy(params: {
    player: AiPublicPlayerView;
    franchise: AiFranchiseContext;
    lot: AiLotContext;
    cricketEvaluation: PlayerEvaluationResult;
    squad: SquadCompositionAnalysis;
    scarcity: PlayerScarcityAnalysis;
    budget: BudgetPlanResult;
    valuation: FranchisePlayerValuation;
    config: AiDecisionConfig;
  }): StrategyEvaluationOutput {
    const {
      player,
      franchise,
      lot,
      cricketEvaluation,
      squad,
      scarcity,
      budget,
      valuation,
      config,
    } = params;

    const reasons: string[] = [...cricketEvaluation.strengths];
    if (scarcity.isRoleScarce) {
      reasons.push(scarcity.reason);
    }

    const legacyEvaluation: AiPlayerEvaluation = {
      interestScore: valuation.franchiseSpecificValue,
      maxWillingnessCrores: valuation.maxWillingnessCrores,
      maxWillingnessInr: valuation.maxWillingnessInr,
      spendableBudgetInr: budget.spendableBudgetInr,
      reservedBudgetInr: budget.protectedReserveInr,
      reasons,
    };

    const eligibility = checkAiBidEligibility(
      player,
      franchise,
      lot,
      legacyEvaluation,
      config
    );

    if (!eligibility.eligible) {
      return { action: 'PASS', eligibility, legacyEvaluation };
    }

    // Phase 3 extra tactical guard: avoid bidding at premium prices on redundant roles
    // when alternatives still exist and the franchise has unfulfilled critical roles.
    if (
      valuation.expectedRoleContribution === 'redundant' &&
      !scarcity.isRoleScarce &&
      (squad.missingWicketkeeper || squad.missingPaceOption || squad.missingSpinOption) &&
      lot.currentBidCrores !== null
    ) {
      return {
        action: 'PASS',
        eligibility: {
          eligible: false,
          reasonCode: 'BELOW_INTEREST_THRESHOLD',
          reason: `${franchise.shortName} saves purse for missing core roles instead of adding redundant ${player.primaryRole} depth.`,
        },
        legacyEvaluation,
      };
    }

    return {
      action: 'BID',
      eligibility,
      legacyEvaluation,
    };
  },
};
