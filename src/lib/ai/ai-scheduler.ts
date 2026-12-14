import crypto from 'node:crypto';
import { MAX_OVERSEAS_PLAYERS } from '@/lib/auction-rules';
import type { AiDifficulty } from '@/db/schema';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { FRANCHISE_PERSONALITY_HINTS } from '@/lib/ai/franchise-hints';
import type { AiResponseStyle } from '@/lib/ai/ai-types';
import { getFranchisePersonality } from '@/lib/ai/franchise-personalities';

export interface SchedulableFranchise {
  franchiseId: string;
  isAi: boolean;
  participantStatus: string;
  remainingSquadSlots: number;
  overseasCount?: number;
}

/**
 * Computes the next eligible AI franchise to act in deterministic round-robin order,
 * skipping AI teams that are leading, already passed, inactive, full, or overseas-capped.
 */
export function pickNextEligibleAiFranchise(
  franchises: readonly SchedulableFranchise[],
  options: {
    leadingFranchiseId: string | null;
    passedFranchiseIds: readonly string[];
    afterFranchiseId?: string | null;
    isOverseasPlayer: boolean;
    maxOverseas?: number;
    currentBidCrores?: number | null;
    expectedValueCrores?: number;
    lotSeed?: string;
  }
): SchedulableFranchise | null {
  const maxOverseas = options.maxOverseas ?? MAX_OVERSEAS_PLAYERS;
  const passedSet = new Set(options.passedFranchiseIds);

  const aiCandidates = franchises.filter((f) => f.isAi);
  if (aiCandidates.length === 0) return null;

  const anchorId = options.afterFranchiseId ?? options.leadingFranchiseId;
  const anchorIdx = anchorId
    ? aiCandidates.findIndex((f) => f.franchiseId === anchorId)
    : -1;

  const eligibleOrdered: SchedulableFranchise[] = [];
  for (let offset = 1; offset <= aiCandidates.length; offset++) {
    const idx =
      anchorIdx >= 0
        ? (anchorIdx + offset) % aiCandidates.length
        : offset - 1;
    const candidate = aiCandidates[idx];
    if (candidate.participantStatus !== 'active') continue;
    if (candidate.franchiseId === options.leadingFranchiseId) continue;
    if (passedSet.has(candidate.franchiseId)) continue;
    if (candidate.remainingSquadSlots <= 0) continue;
    if (
      options.isOverseasPlayer &&
      (candidate.overseasCount ?? 0) >= maxOverseas
    ) {
      continue;
    }
    eligibleOrdered.push(candidate);
  }

  if (eligibleOrdered.length <= 1 || options.currentBidCrores === undefined) {
    return eligibleOrdered[0] ?? null;
  }

  const bidRatio =
    options.currentBidCrores !== null && (options.expectedValueCrores ?? 0) > 0
      ? options.currentBidCrores / (options.expectedValueCrores as number)
      : 0;

  // Entry-timing intelligence:
  // Early in a lot (opening / low bid ratio), prioritize early aggressors & trackers
  // so snipers wait for bidding to heat up; later in a war, give snipers full priority.
  const scored = eligibleOrdered.map((candidate, roundRobinPos) => {
    const hint = FRANCHISE_PERSONALITY_HINTS[candidate.franchiseId.toLowerCase()];
    const style = hint?.openingStyle ?? 'measured_tracker';
    let priority = 0;
    if (bidRatio < 0.45) {
      priority =
        style === 'early_aggressor'
          ? 30
          : style === 'measured_tracker'
            ? 18
            : style === 'value_opportunist'
              ? 8
              : 0;
    } else {
      priority =
        style === 'late_sniper'
          ? 28
          : style === 'early_aggressor'
            ? 20
            : style === 'measured_tracker'
              ? 16
              : 10;
    }
    const tieHash = options.lotSeed
      ? crypto
          .createHash('sha1')
          .update(`${options.lotSeed}:${candidate.franchiseId}`)
          .digest()[0]
      : 0;
    return {
      candidate,
      score: priority * 100 + (eligibleOrdered.length - roundRobinPos) * 5 + (tieHash % 23),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.candidate ?? null;
}

/**
 * Computes a bounded, natural server-side delay (ms) for the next AI response,
 * reflecting franchise response style ('quick' | 'normal' | 'deliberate') while
 * remaining strictly clamped inside the authoritative auction timer deadline.
 */
export function computeAiResponseSchedule(
  difficulty: AiDifficulty | string | null | undefined,
  options?: {
    nowMs?: number;
    timerExpiresAtMs?: number | null;
    overrideDelayMs?: number;
    franchiseId?: string | null;
    responseStyle?: AiResponseStyle;
  }
): { delayMs: number; scheduledAt: Date } {
  const nowMs = options?.nowMs ?? Date.now();
  const config = getAiConfigForDifficulty(difficulty);

  const style: AiResponseStyle =
    options?.responseStyle ??
    (options?.franchiseId
      ? getFranchisePersonality(options.franchiseId).responseStyle
      : 'normal');
  const styleOffsetMs =
    style === 'quick' ? -180 : style === 'deliberate' ? 220 : 0;

  let delayMs: number;
  if (typeof options?.overrideDelayMs === 'number') {
    delayMs = Math.max(0, options.overrideDelayMs);
  } else {
    const minMs = Math.max(550, config.responseDelayMinMs + styleOffsetMs);
    const maxMs = Math.max(minMs + 100, config.responseDelayMaxMs + styleOffsetMs);
    const span = maxMs - minMs + 1;
    delayMs = minMs + crypto.randomInt(0, span);
  }

  if (options?.timerExpiresAtMs) {
    const remainingMs = Math.max(0, options.timerExpiresAtMs - nowMs);
    if (remainingMs > 1200) {
      delayMs = Math.min(delayMs, remainingMs - 800);
    } else {
      delayMs = Math.min(delayMs, 300);
    }
  }

  return {
    delayMs,
    scheduledAt: new Date(nowMs + delayMs),
  };
}
