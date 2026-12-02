import { formatCrores } from '@/lib/utils';
import { inrToCrores } from '@/lib/auction-rules';
import type {
  AiDecisionConfig,
  AiEligibilityResult,
  AiFranchiseContext,
  AiLotContext,
  AiPlayerEvaluation,
  AiPublicPlayerView,
} from '@/lib/ai/ai-types';

/**
 * Verifies whether an AI franchise is eligible to place the next valid bid on the active player.
 */
export function checkAiBidEligibility(
  player: AiPublicPlayerView,
  franchise: AiFranchiseContext,
  lot: AiLotContext,
  evaluation: AiPlayerEvaluation,
  config: AiDecisionConfig
): AiEligibilityResult {
  if (franchise.participantStatus !== 'active') {
    return {
      eligible: false,
      reasonCode: 'AI_INACTIVE',
      reason: `AI participant status is "${franchise.participantStatus}".`,
    };
  }

  if (lot.leadingFranchiseId === franchise.franchiseId) {
    return {
      eligible: false,
      reasonCode: 'ALREADY_LEADING',
      reason: `${franchise.shortName} already holds the highest bid.`,
    };
  }

  if (lot.passedFranchiseIds.includes(franchise.franchiseId)) {
    return {
      eligible: false,
      reasonCode: 'ALREADY_PASSED',
      reason: `${franchise.shortName} has already passed on this lot.`,
    };
  }

  if (
    franchise.remainingSquadSlots <= 0 ||
    franchise.playersPurchased >= config.maxSquadSize
  ) {
    return {
      eligible: false,
      reasonCode: 'SQUAD_FULL',
      reason: `${franchise.shortName} squad is full (${config.maxSquadSize}/${config.maxSquadSize}).`,
    };
  }

  if (player.isOverseas && franchise.overseasCount >= config.maxOverseas) {
    return {
      eligible: false,
      reasonCode: 'OVERSEAS_LIMIT',
      reason: `${franchise.shortName} has reached the overseas limit (${config.maxOverseas}/${config.maxOverseas}).`,
    };
  }

  if (franchise.remainingPurseInr < lot.nextValidBidInr) {
    return {
      eligible: false,
      reasonCode: 'INSUFFICIENT_PURSE',
      reason: `${franchise.shortName} cannot afford ${formatCrores(lot.nextValidBidCrores)} (remaining ${formatCrores(inrToCrores(franchise.remainingPurseInr))}).`,
    };
  }

  if (evaluation.spendableBudgetInr < lot.nextValidBidInr) {
    return {
      eligible: false,
      reasonCode: 'RESERVE_BUDGET_PROTECTED',
      reason: `${franchise.shortName} is protecting reserve budget for minimum squad slots.`,
    };
  }

  const needsSquadFillAtBase =
    lot.currentBidCrores === null &&
    franchise.playersPurchased < config.minSquadSize &&
    evaluation.interestScore >= Math.max(10, config.interestThreshold - 15);

  if (
    evaluation.interestScore < config.interestThreshold &&
    !needsSquadFillAtBase
  ) {
    return {
      eligible: false,
      reasonCode: 'BELOW_INTEREST_THRESHOLD',
      reason: `Interest score ${evaluation.interestScore} is below threshold ${config.interestThreshold}.`,
    };
  }

  if (lot.nextValidBidInr > evaluation.maxWillingnessInr) {
    return {
      eligible: false,
      reasonCode: 'EXCEEDS_MAX_WILLINGNESS',
      reason: `Next bid ${formatCrores(lot.nextValidBidCrores)} exceeds max willingness ${formatCrores(evaluation.maxWillingnessCrores)}.`,
    };
  }

  return { eligible: true };
}
