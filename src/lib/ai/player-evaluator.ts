import crypto from 'node:crypto';
import {
  croresToInr,
  INR_PER_LAKH,
  inrToCrores,
} from '@/lib/auction-rules';
import type {
  AiDecisionConfig,
  AiFranchiseContext,
  AiPlayerEvaluation,
  AiPublicPlayerView,
} from '@/lib/ai/ai-types';

/**
 * Computes a deterministic pseudo-offset in [-12, +18] from public AI identity + player ID
 * so different AI franchises have natural, reproducible preferences without random bidding.
 */
function computeDeterministicPreferenceOffset(
  aiIdentifier: string,
  playerId: string
): number {
  const digest = crypto
    .createHash('sha256')
    .update(`${aiIdentifier}:${playerId}`)
    .digest();
  // Map 0..255 deterministically into -12..+18 (31 discrete steps)
  return (digest[0] % 31) - 12;
}

/**
 * Evaluates a player using only public auction catalog information and the AI's own budget/squad state.
 */
export function evaluatePlayerForAi(
  player: AiPublicPlayerView,
  franchise: AiFranchiseContext,
  config: AiDecisionConfig
): AiPlayerEvaluation {
  const reasons: string[] = [];

  let score =
    player.basePriceCrores >= 2.0
      ? 58
      : player.basePriceCrores >= 1.0
      ? 48
      : 38;
  reasons.push(`Base tier score: ${score}`);

  if (player.isCapped) {
    score += 10;
    reasons.push('Capped player bonus: +10');
  }

  if (franchise.playersPurchased < config.minSquadSize) {
    score += 8;
    reasons.push('Squad-fill priority: +8');
  }

  const offset = computeDeterministicPreferenceOffset(
    franchise.aiIdentifier,
    player.playerId
  );
  score += offset;
  reasons.push(`AI profile affinity: ${offset >= 0 ? `+${offset}` : offset}`);

  const interestScore = Math.max(0, Math.min(100, Math.round(score)));

  // Reserve budget to ensure AI can still afford remaining minimum squad slots
  const remainingRequiredAfterBuy = Math.max(
    0,
    config.minSquadSize - (franchise.playersPurchased + 1)
  );
  const reservedBudgetInr =
    remainingRequiredAfterBuy *
    config.reserveBudgetPerRequiredSlotLakhs *
    INR_PER_LAKH;
  const spendableBudgetInr = Math.max(
    0,
    franchise.remainingPurseInr - reservedBudgetInr
  );

  // Compute deterministic willingness-to-pay multiplier from interest score
  const effectiveMultiplier =
    1 +
    (interestScore / 100) * Math.max(0, config.maxWillingnessMultiplier - 1);
  const rawWillingnessLakhs = Math.floor(
    (player.basePriceInr / INR_PER_LAKH) * effectiveMultiplier
  );
  const rawWillingnessInr = rawWillingnessLakhs * INR_PER_LAKH;

  const capInr = croresToInr(config.maxSinglePlayerCapCrores);
  const maxWillingnessInr = Math.max(
    0,
    Math.min(
      rawWillingnessInr,
      capInr,
      spendableBudgetInr,
      franchise.remainingPurseInr
    )
  );

  return {
    interestScore,
    maxWillingnessCrores: inrToCrores(maxWillingnessInr),
    maxWillingnessInr,
    spendableBudgetInr,
    reservedBudgetInr,
    reasons,
  };
}
