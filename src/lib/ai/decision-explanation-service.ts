import { formatCrores } from '@/lib/utils';
import type {
  AiDecisionConfig,
  AiEligibilityResult,
  AiFranchiseContext,
  AiLotContext,
  AiPublicPlayerView,
  BudgetPlanResult,
  DecisionExplanation,
  DecisionExplanationFactor,
  FranchisePersonalityProfile,
  FranchisePlayerValuation,
  PlayerEvaluationResult,
  PlayerScarcityAnalysis,
  SquadCompositionAnalysis,
} from '@/lib/ai/ai-types';

/**
 * DecisionExplanationService: builds clear, truthful, inspectable explanations
 * combining franchise personality, cricket quality, squad balance, scarcity, and budget discipline.
 */
export const DecisionExplanationService = {
  buildExplanation(params: {
    action: 'BID' | 'PASS';
    player: AiPublicPlayerView;
    franchise: AiFranchiseContext;
    lot: AiLotContext;
    evaluation: PlayerEvaluationResult;
    squad: SquadCompositionAnalysis;
    scarcity: PlayerScarcityAnalysis;
    budget: BudgetPlanResult;
    valuation: FranchisePlayerValuation;
    personality: FranchisePersonalityProfile;
    config: AiDecisionConfig;
    eligibility: AiEligibilityResult;
  }): DecisionExplanation {
    const {
      action,
      player,
      franchise,
      lot,
      evaluation,
      squad,
      scarcity,
      budget,
      valuation,
      personality,
      config,
      eligibility,
    } = params;

    const reasons: string[] = [];
    const factors: DecisionExplanationFactor[] = [];

    // 1. Personality alignment factor
    const personalityAligned = valuation.personalityPreferenceScore >= 68;
    const personalityNote = personalityAligned
      ? `${franchise.shortName} (${personality.personalityName}) values ${player.primaryRole.toLowerCase()} & versatility fit (${valuation.personalityPreferenceScore}/100).`
      : `Personality alignment ${valuation.personalityPreferenceScore}/100 under ${personality.personalityName}.`;

    factors.push({
      label: 'Franchise Personality',
      impact: personalityAligned ? 'positive' : 'neutral',
      detail: personalityNote,
    });

    // 2. Player quality & data confidence factor
    const qualityDetail =
      evaluation.recentFormScore !== null
        ? `Quality ${evaluation.overallQualityScore}/100 with verified stats (${evaluation.confidenceLevel} confidence).`
        : `Catalog quality ${evaluation.overallQualityScore}/100 (${evaluation.confidenceLevel} confidence; match stats unavailable).`;

    factors.push({
      label: 'Cricket Quality',
      impact: evaluation.overallQualityScore >= 60 ? 'positive' : 'neutral',
      detail: qualityDetail,
    });

    // 3. Squad role need factor
    const roleNeed = squad.roleNeedScores[player.primaryRole] ?? 50;
    const isCriticalRole =
      (player.primaryRole === 'Wicketkeeper' && squad.missingWicketkeeper) ||
      (evaluation.bowlingCategory === 'spin' && squad.missingSpinOption) ||
      (evaluation.bowlingCategory === 'pace' && squad.missingPaceOption) ||
      squad.missingRoles.includes(player.primaryRole);

    if (isCriticalRole) {
      const styleNote =
        evaluation.bowlingCategory === 'pace' && personality.pacePriority >= 75
          ? `${franchise.shortName} prioritizes pace bowling and still needs a frontline fast bowler.`
          : evaluation.bowlingCategory === 'spin' && personality.spinPriority >= 75
          ? `${franchise.shortName} prioritizes spin options and needs a frontline spinner.`
          : `${franchise.shortName} currently lacks a primary ${player.primaryRole.toLowerCase()} option.`;
      reasons.push(styleNote);
      factors.push({ label: 'Squad Need', impact: 'positive', detail: styleNote });
    } else if (valuation.expectedRoleContribution === 'redundant') {
      const msg = `${franchise.shortName} already has depth at ${player.primaryRole} (role need ${roleNeed}/100).`;
      reasons.push(msg);
      factors.push({ label: 'Squad Need', impact: 'negative', detail: msg });
    } else {
      factors.push({
        label: 'Squad Need',
        impact: roleNeed >= 55 ? 'positive' : 'neutral',
        detail: `Role need ${roleNeed}/100 (${valuation.expectedRoleContribution.replace('_', ' ')}).`,
      });
    }

    // 4. Scarcity & alternatives factor
    const waitingBecauseAlternatives =
      action === 'PASS' &&
      !scarcity.isRoleScarce &&
      scarcity.relevantAlternativesCount >= 10 &&
      config.alternativeConsideration >= 0.55;

    factors.push({
      label: 'Pool Scarcity',
      impact: scarcity.isRoleScarce ? 'positive' : 'neutral',
      detail: scarcity.reason,
    });

    if (waitingBecauseAlternatives) {
      reasons.push(
        `${franchise.shortName} prefers to wait because ${scarcity.relevantAlternativesCount} suitable alternatives remain in upcoming sets.`
      );
    } else if (scarcity.isRoleScarce && config.scarcityAwareness >= 0.5) {
      reasons.push(scarcity.reason);
    }

    // 5. Budget & reserve protection factor
    const reserveCrores = budget.protectedReserveInr / 10_000_000;
    const spendableCrores = budget.spendableBudgetInr / 10_000_000;
    factors.push({
      label: 'Purse & Reserve',
      impact:
        budget.pursePressure === 'critical' || budget.pursePressure === 'high'
          ? 'negative'
          : 'positive',
      detail: `Spendable ${formatCrores(spendableCrores)} after preserving ${formatCrores(reserveCrores)} reserve (${config.difficulty} discipline).`,
    });

    if (action === 'BID') {
      if (player.primaryRole === 'All-rounder' && personality.allRounderPriority >= 75) {
        reasons.push(
          `${player.fullName} fits ${franchise.shortName}'s preference for versatile all-rounders.`
        );
      }
      reasons.unshift(
        `${franchise.shortName} bids ${formatCrores(lot.nextValidBidCrores)} for ${player.fullName} (value ${valuation.franchiseSpecificValue}/100, ${personality.personalityName}).`
      );
      return {
        headline: `${franchise.shortName} bids ${formatCrores(lot.nextValidBidCrores)} • ${personality.personalityName}`,
        reasons,
        factors,
      };
    }

    if (eligibility.reasonCode === 'RESERVE_BUDGET_PROTECTED') {
      reasons.unshift(
        `${franchise.shortName} is preserving ${formatCrores(reserveCrores)} reserve funds for remaining squad requirements.`
      );
    } else if (eligibility.reasonCode === 'EXCEEDS_MAX_WILLINGNESS') {
      reasons.unshift(
        `Next bid (${formatCrores(lot.nextValidBidCrores)}) exceeds ${franchise.shortName}'s maximum valuation (${formatCrores(valuation.maxWillingnessCrores)}).`
      );
    } else {
      reasons.unshift(
        eligibility.reason ??
          `${franchise.shortName} passes at ${formatCrores(lot.nextValidBidCrores)}.`
      );
    }

    return {
      headline: `${franchise.shortName} passes on ${player.fullName} • ${personality.personalityName}`,
      reasons,
      factors,
    };
  },
};
