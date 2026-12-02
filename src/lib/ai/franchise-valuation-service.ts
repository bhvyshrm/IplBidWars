import crypto from 'node:crypto';
import { INR_PER_CRORE, INR_PER_LAKH } from '@/lib/auction-rules';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { getFranchisePersonality } from '@/lib/ai/franchise-personalities';
import type {
  AiDecisionConfig,
  AiFranchiseContext,
  AiPublicPlayerView,
  BudgetPlanResult,
  ExpectedRoleContribution,
  FranchisePersonalityProfile,
  FranchisePlayerValuation,
  PlayerEvaluationResult,
  PlayerScarcityAnalysis,
  PriorityTier,
  SquadCompositionAnalysis,
} from '@/lib/ai/ai-types';

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function deterministicFranchiseOffset(
  franchiseId: string,
  playerId: string,
  amplitude: number
): number {
  if (amplitude <= 0) return 0;
  const hash = crypto
    .createHash('sha1')
    .update(`${franchiseId}:${playerId}`)
    .digest();
  const span = amplitude * 2 + 1;
  return (hash[0] % span) - amplitude;
}

function computeFranchiseRoleNeed(
  player: AiPublicPlayerView,
  evaluation: PlayerEvaluationResult,
  squad: SquadCompositionAnalysis,
  config: AiDecisionConfig
): number {
  let rawNeed = squad.roleNeedScores[player.primaryRole] ?? 50;

  if (evaluation.bowlingCategory === 'pace') {
    rawNeed = Math.round(rawNeed * 0.55 + squad.paceNeedScore * 0.45);
  } else if (evaluation.bowlingCategory === 'spin') {
    rawNeed = Math.round(rawNeed * 0.55 + squad.spinNeedScore * 0.45);
  }

  if (player.primaryRole === 'Wicketkeeper' && squad.missingWicketkeeper) {
    rawNeed = Math.max(rawNeed, 92);
  }

  if (
    squad.insufficientBattingDepth &&
    (player.primaryRole === 'Batter' ||
      player.primaryRole === 'All-rounder' ||
      player.primaryRole === 'Wicketkeeper')
  ) {
    rawNeed += 8;
  }

  if (squad.insufficientBowlingDepth && evaluation.bowlingCategory !== 'none') {
    rawNeed += 10;
  }

  if (
    player.primaryRole === 'Wicketkeeper' &&
    squad.countsByRole.Wicketkeeper >= config.roleRequirements.maxWicketkeepers
  ) {
    rawNeed = Math.min(rawNeed, 14);
  }

  if (
    player.primaryRole === 'Batter' &&
    squad.countsByRole.Batter >= config.roleRequirements.maxBatters
  ) {
    rawNeed = Math.min(rawNeed, 18);
  }

  if (squad.overInvestedRoles.includes(player.primaryRole)) {
    rawNeed -= 18;
  }

  // Easy difficulty has a narrower squad-planning horizon, blending distant needs toward 50
  const horizonAdjusted = Math.round(
    50 + (rawNeed - 50) * clamp(config.squadPlanningHorizon, 0.25, 1)
  );
  return clamp(horizonAdjusted, 0, 100);
}

/**
 * Evaluates how well this player matches the franchise's configurable personality profile (0-100).
 * Personality influences role/style/age/impact preferences without fabricating cricket quality.
 */
function computePersonalityPreferenceScore(
  player: AiPublicPlayerView,
  evaluation: PlayerEvaluationResult,
  personality: FranchisePersonalityProfile,
  squad: SquadCompositionAnalysis,
  config: AiDecisionConfig
): number {
  const weightedComponents: number[] = [];

  // 1. Primary role & bowling style affinity (weighted heavily so franchise identity shines cleanly)
  switch (player.primaryRole) {
    case 'Batter':
      weightedComponents.push(personality.battingPriority, personality.battingPriority);
      break;
    case 'Bowler': {
      const paceFit = Math.round(
        personality.bowlingPriority * 0.4 + personality.pacePriority * 0.6
      );
      weightedComponents.push(paceFit, paceFit);
      break;
    }
    case 'Spinner': {
      const spinFit = Math.round(
        personality.bowlingPriority * 0.4 + personality.spinPriority * 0.6
      );
      weightedComponents.push(spinFit, spinFit);
      break;
    }
    case 'All-rounder': {
      const arFit = Math.round(
        personality.allRounderPriority * 0.65 +
          (evaluation.bowlingCategory === 'spin'
            ? personality.spinPriority
            : evaluation.bowlingCategory === 'pace'
            ? personality.pacePriority
            : personality.battingPriority) *
            0.35
      );
      weightedComponents.push(arFit, arFit);
      break;
    }
    case 'Wicketkeeper': {
      const wkFit = Math.round(
        personality.wicketkeeperPriority * 0.65 + personality.battingPriority * 0.35
      );
      weightedComponents.push(wkFit, wkFit);
      break;
    }
  }

  // 2. Experience vs emerging/uncapped preference
  if (typeof player.age === 'number') {
    if (player.age >= 29 || (player.isCapped && player.age >= 26)) {
      weightedComponents.push(personality.experiencePreference);
    } else if (player.age <= 23) {
      weightedComponents.push(personality.youngPlayerPreference);
    } else {
      weightedComponents.push(
        Math.round(
          (personality.experiencePreference + personality.youngPlayerPreference) * 0.5
        )
      );
    }
  } else {
    weightedComponents.push(
      player.isCapped ? personality.experiencePreference : personality.youngPlayerPreference
    );
  }

  // 3. Versatility match
  const versatilityMatch =
    evaluation.versatilityScore >= 65
      ? personality.versatilityPreference
      : 55 - Math.round((personality.versatilityPreference - 55) * 0.25);
  weightedComponents.push(versatilityMatch);

  // 4. Impact star vs Indian core fit
  const isHighImpactCandidate =
    evaluation.overallQualityScore >= 70 || player.basePriceCrores >= 2.0;
  if (isHighImpactCandidate) {
    weightedComponents.push(personality.impactPlayerPreference);
  } else if (!player.isOverseas) {
    weightedComponents.push(personality.indianCorePreference);
  } else {
    weightedComponents.push(Math.max(35, 100 - personality.indianCorePreference + 25));
  }

  // 5. Overseas headroom discipline inside strategy fit
  const overseasRemainingHeadroom = Math.max(
    0,
    config.maxOverseas - squad.overseasPlayers
  );
  if (player.isOverseas && overseasRemainingHeadroom === 0) {
    return 0;
  }
  if (!player.isOverseas && overseasRemainingHeadroom <= 2) {
    weightedComponents.push(Math.max(personality.indianCorePreference, 82));
  }

  const avg =
    weightedComponents.reduce((sum, val) => sum + val, 0) /
    Math.max(1, weightedComponents.length);

  return clamp(Math.round(avg), 0, 100);
}

/**
 * FranchiseValuationService: computes final franchise-specific valuation by combining:
 *   Final Franchise Value = Quality + Squad Fit + Personality Preference + Context/Scarcity - Risk
 * while strictly keeping monetary calculations in integer INR.
 */
export const FranchiseValuationService = {
  valuePlayerForFranchise(
    player: AiPublicPlayerView,
    evaluation: PlayerEvaluationResult,
    squad: SquadCompositionAnalysis,
    scarcity: PlayerScarcityAnalysis,
    budget: BudgetPlanResult,
    franchise: AiFranchiseContext,
    configInput?: Partial<AiDecisionConfig>,
    personalityOverride?: Partial<FranchisePersonalityProfile>
  ): FranchisePlayerValuation {
    const config = getAiConfigForDifficulty(franchise.difficulty, configInput);
    const personality = getFranchisePersonality(
      franchise.franchiseId,
      personalityOverride
    );
    const w = config.weights;

    const squadFitScore = computeFranchiseRoleNeed(
      player,
      evaluation,
      squad,
      config
    );
    const personalityPreferenceScore = computePersonalityPreferenceScore(
      player,
      evaluation,
      personality,
      squad,
      config
    );

    // Difficulty precision compresses or preserves statistical quality separation
    const tierMidpoint =
      player.basePriceCrores >= 2.0 ? 74 : player.basePriceCrores >= 1.0 ? 60 : 48;
    const perceivedQuality =
      evaluation.overallQualityScore * config.evaluationPrecision +
      tierMidpoint * (1 - config.evaluationPrecision);

    // Scarcity signal modulated by difficulty awareness and franchise sensitivity
    const effectiveScarcity =
      50 +
      (scarcity.scarcityScore - 50) *
        clamp(
          config.scarcityAwareness * (0.7 + personality.scarcitySensitivity / 250),
          0.15,
          1.25
        );

    // Risk penalty modulated by difficulty risk sensitivity and personality riskTolerance
    const riskFactor = clamp(
      config.riskSensitivity * (1.15 - personality.riskTolerance / 160),
      0.15,
      1.15
    );
    const riskDeduction = evaluation.riskScore * w.riskAndUncertainty * riskFactor * 0.55;

    // Combine normalized sub-scores: Quality + Squad Fit + Personality Preference + Scarcity - Risk
    const qualityWeight =
      w.overallPerformance + w.recentPerformance + w.iplSuitability + w.versatility;
    const personalityWeight = Math.max(0.24, w.franchiseStrategyFit * 4.8);
    const totalWeight =
      qualityWeight + w.squadRoleRequirement + w.playerScarcity + personalityWeight;

    const weightedNumerator =
      perceivedQuality * qualityWeight +
      squadFitScore * w.squadRoleRequirement +
      effectiveScarcity * w.playerScarcity +
      personalityPreferenceScore * personalityWeight -
      riskDeduction;

    const baseComposite =
      totalWeight > 0 ? weightedNumerator / totalWeight : perceivedQuality;

    // Slight fill bonus for affordable depth when below min squad target
    const squadFillBoost =
      squad.totalPlayers < config.minSquadSize &&
      squadFitScore >= 40 &&
      player.basePriceCrores <= 1.0
        ? 5
        : 0;

    // Strong dampening when role is saturated / redundant (scaled by planning horizon)
    const redundancyPenalty =
      squadFitScore <= 22
        ? Math.round(16 * config.squadPlanningHorizon)
        : squadFitScore <= 36
        ? Math.round(7 * config.squadPlanningHorizon)
        : 0;

    const dispersion = deterministicFranchiseOffset(
      franchise.franchiseId,
      player.playerId,
      config.decisionNoiseBand
    );

    const franchiseSpecificValue = clamp(
      Math.round(baseComposite + squadFillBoost - redundancyPenalty + dispersion),
      0,
      100
    );

    let priorityTier: PriorityTier = 'low_fit';
    if (squadFitScore >= 78 && franchiseSpecificValue >= 60) {
      priorityTier = 'critical_need';
    } else if (
      squadFitScore >= 60 ||
      (franchiseSpecificValue >= 64 && personalityPreferenceScore >= 65)
    ) {
      priorityTier = 'high_fit';
    } else if (squadFitScore >= 38 && franchiseSpecificValue >= 42) {
      priorityTier = 'useful_depth';
    }

    let expectedRoleContribution: ExpectedRoleContribution = 'squad_depth';
    if (squadFitScore <= 22) {
      expectedRoleContribution = 'redundant';
    } else if (
      evaluation.overallQualityScore >= 72 &&
      priorityTier === 'critical_need'
    ) {
      expectedRoleContribution = 'core_starter';
    } else if (
      priorityTier === 'critical_need' ||
      priorityTier === 'high_fit'
    ) {
      expectedRoleContribution = 'key_specialist';
    }

    const squadBalanceImprovement = clamp(
      Math.round((squadFitScore - 40) * 0.65),
      -20,
      40
    );

    // Willingness-to-pay multiplier inside [0.75, config.maxWillingnessMultiplier],
    // shaped by value, personality aggression/conservatism, scarcity, and alternatives.
    const ratio = clamp((franchiseSpecificValue - 28) / 66, 0, 1);
    let targetMultiplier = 0.8 + ratio * (config.maxWillingnessMultiplier - 0.8);

    // Aggression & impact appetite influence willingness for top priority targets
    const personalityAggressionFactor =
      1 + ((personality.aggression - 58) / 380) - ((personality.budgetConservatism - 55) / 520);
    targetMultiplier *= clamp(personalityAggressionFactor, 0.82, 1.2);

    if (priorityTier === 'critical_need' && scarcity.isRoleScarce && config.scarcityAwareness >= 0.6) {
      targetMultiplier *= 1.15;
    } else if (expectedRoleContribution === 'redundant') {
      targetMultiplier *= 0.62;
    }

    // Hard/Medium alternative-player consideration: trim bids if abundant alternatives exist
    // for non-critical roles so AI waits rather than overpaying early.
    if (
      !scarcity.isRoleScarce &&
      scarcity.relevantAlternativesCount >= 10 &&
      priorityTier !== 'critical_need' &&
      config.alternativeConsideration >= 0.55
    ) {
      const waitDiscipline =
        1 - 0.14 * config.alternativeConsideration * (0.7 + personality.budgetConservatism / 250);
      targetMultiplier *= clamp(waitDiscipline, 0.78, 1.0);
    }

    // Purse pressure moderation & surplus competition lift
    if (budget.pursePressure === 'critical' && priorityTier !== 'critical_need') {
      targetMultiplier *= 0.72;
    } else if (budget.pursePressure === 'high' && priorityTier !== 'critical_need') {
      targetMultiplier *= 0.86;
    } else if (
      budget.pursePressure === 'low' &&
      (priorityTier === 'critical_need' || priorityTier === 'high_fit') &&
      franchiseSpecificValue >= 62
    ) {
      targetMultiplier *= 1.12;
    }

    // On Easy difficulty, casual valuation occasionally inflates mediocre lots slightly,
    // without ever bypassing hard budget reserves or max multiplier cap.
    if (config.difficulty === 'easy' && dispersion > 4) {
      targetMultiplier *= 1.08;
    }

    const cappedMultiplier = clamp(
      targetMultiplier,
      0.5,
      config.maxWillingnessMultiplier
    );

    const basePlusComputedInr =
      Math.floor((player.basePriceInr * cappedMultiplier) / INR_PER_LAKH) *
      INR_PER_LAKH;

    const minViableFloorInr =
      franchiseSpecificValue >= config.interestThreshold &&
      expectedRoleContribution !== 'redundant'
        ? player.basePriceInr
        : basePlusComputedInr;

    const singlePlayerCapInr = Math.round(
      config.maxSinglePlayerCapCrores * INR_PER_CRORE
    );

    const budgetCapInr =
      priorityTier === 'critical_need'
        ? budget.maxAffordableForLotInr
        : Math.min(
            budget.maxAffordableForLotInr,
            Math.max(player.basePriceInr, budget.recommendedMaxForPlayerInr)
          );

    const maxWillingnessInr = Math.max(
      0,
      Math.min(
        Math.max(basePlusComputedInr, minViableFloorInr),
        singlePlayerCapInr,
        budgetCapInr,
        franchise.remainingPurseInr
      )
    );

    const roundedMaxWillingnessInr =
      Math.floor(maxWillingnessInr / INR_PER_LAKH) * INR_PER_LAKH;
    const maxWillingnessCrores = Number(
      (roundedMaxWillingnessInr / INR_PER_CRORE).toFixed(2)
    );

    const budgetImpactPct =
      franchise.remainingPurseInr > 0
        ? clamp(
            Math.round(
              (roundedMaxWillingnessInr / franchise.remainingPurseInr) * 100
            ),
            0,
            100
          )
        : 100;

    return {
      generalPlayerQuality: evaluation.overallQualityScore,
      franchiseSpecificValue,
      personalityPreferenceScore,
      squadFitScore,
      maxWillingnessInr: roundedMaxWillingnessInr,
      maxWillingnessCrores,
      expectedRoleContribution,
      budgetImpactPct,
      squadBalanceImprovement,
      priorityTier,
    };
  },
};
