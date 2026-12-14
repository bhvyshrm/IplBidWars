import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { BudgetPlanningService } from '@/lib/ai/budget-planning-service';
import { BidStrategyService } from '@/lib/ai/bid-strategy-service';
import { DecisionExplanationService } from '@/lib/ai/decision-explanation-service';
import { getFranchisePersonality } from '@/lib/ai/franchise-personalities';
import { FranchiseValuationService } from '@/lib/ai/franchise-valuation-service';
import { PlayerEvaluationService } from '@/lib/ai/player-evaluation-service';
import { PlayerScarcityService } from '@/lib/ai/player-scarcity-service';
import { resolveSessionStrategyForFranchise } from '@/lib/ai/session-strategy';
import { SquadAnalysisService } from '@/lib/ai/squad-analysis-service';
import type {
  AiBidDecision,
  AiDecisionConfig,
  AiFranchiseContext,
  AiLotContext,
  AiPublicPlayerView,
  FranchisePersonalityProfile,
  RemainingPoolSummary,
} from '@/lib/ai/ai-types';

export interface DecideAiActionContextExtras {
  remainingPool?: RemainingPoolSummary | null;
  personalityOverride?: Partial<FranchisePersonalityProfile>;
}

/**
 * Computes a deterministic, explainable, cricket-intelligent BID or PASS decision
 * combining player evaluation, franchise personality, difficulty sophistication, and budget safety.
 */
export function decideAiAction(
  player: AiPublicPlayerView,
  franchise: AiFranchiseContext,
  lot: AiLotContext,
  configOverrides?: Partial<AiDecisionConfig>,
  contextExtras?: DecideAiActionContextExtras
): AiBidDecision {
  const config = getAiConfigForDifficulty(franchise.difficulty, configOverrides);
  const personality = getFranchisePersonality(
    franchise.franchiseId,
    contextExtras?.personalityOverride
  );

  // 1. Session-independent cricket player evaluation (with caching)
  const cricketEvaluation = PlayerEvaluationService.evaluatePlayer(
    player,
    config
  );

  // 2. Franchise squad balance & role requirement assessment
  const squadAnalysis = SquadAnalysisService.analyzeSquad(franchise, config);

  // 3. Remaining pool scarcity assessment
  const scarcity = PlayerScarcityService.assessPlayerScarcity(
    player,
    contextExtras?.remainingPool
  );

  // 4. Resolve per-session dynamic AI strategy (signature targets, rivalries, pacing)
  const sessionStrategy =
    franchise.sessionStrategy ??
    (lot.sessionId
      ? resolveSessionStrategyForFranchise({
          sessionId: lot.sessionId,
          aiStrategyState: lot.sessionStrategyState,
          franchiseId: franchise.franchiseId,
        })
      : null);
  const franchiseWithStrategy: AiFranchiseContext =
    sessionStrategy && !franchise.sessionStrategy
      ? { ...franchise, sessionStrategy }
      : franchise;
  const isSignatureTarget = Boolean(
    sessionStrategy?.signatureTargetIds.includes(player.playerId)
  );

  // 5. Integer-INR reserve and budget planning (difficulty + personality + tier)
  const budgetPlan = BudgetPlanningService.planBudget(
    squadAnalysis,
    config,
    personality,
    {
      auctionTier: player.auctionTier,
      isSignatureTarget,
    }
  );

  // 6. Franchise-specific valuation integrating quality, squad fit, personality, and context
  const valuation = FranchiseValuationService.valuePlayerForFranchise(
    player,
    cricketEvaluation,
    squadAnalysis,
    scarcity,
    budgetPlan,
    franchiseWithStrategy,
    configOverrides,
    personality,
    { lot }
  );

  // 7. Hard eligibility & tactical bid strategy evaluation
  const strategy = BidStrategyService.evaluateBidStrategy({
    player,
    franchise: franchiseWithStrategy,
    lot,
    cricketEvaluation,
    squad: squadAnalysis,
    scarcity,
    budget: budgetPlan,
    valuation,
    config,
  });

  // 7. Human-readable explanation combining personality & cricket intelligence
  const explanation = DecisionExplanationService.buildExplanation({
    action: strategy.action,
    player,
    franchise,
    lot,
    evaluation: cricketEvaluation,
    squad: squadAnalysis,
    scarcity,
    budget: budgetPlan,
    valuation,
    personality,
    config,
    eligibility: strategy.eligibility,
  });

  return {
    action: strategy.action,
    franchiseId: franchise.franchiseId,
    aiIdentifier: franchise.aiIdentifier,
    nextValidBidCrores: lot.nextValidBidCrores,
    nextValidBidInr: lot.nextValidBidInr,
    evaluation: strategy.legacyEvaluation,
    eligibility: strategy.eligibility,
    cricketEvaluation,
    squadAnalysis,
    scarcity,
    budgetPlan,
    valuation,
    personality,
    explanation,
  };
}
