import type { VerifiedPlayerStats } from '@/db/schema';
import type { NormalizedPlayerStats } from '@/lib/ai/ai-types';

const SAMPLE_SHRINKAGE_K = 18;
const NEUTRAL_PRIOR = 0.42;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function normalizeLinear(value: number, min: number, max: number): number {
  if (max === min) return 0.5;
  return clamp01((value - min) / (max - min));
}

function shrinkTowardPrior(
  rawScore: number,
  sampleReliability: number,
  prior: number = NEUTRAL_PRIOR
): number {
  return clamp01(sampleReliability * rawScore + (1 - sampleReliability) * prior);
}

/**
 * StatNormalizationService: normalizes verified batting, bowling, keeping, and recent-form
 * statistics onto [0, 1] with sample-size Bayesian shrinkage and zero double-counting.
 */
export const StatNormalizationService = {
  computeSampleReliability(matches: number | undefined): number {
    if (typeof matches !== 'number' || !Number.isFinite(matches) || matches <= 0) {
      return 0.15;
    }
    return clamp01(matches / (matches + SAMPLE_SHRINKAGE_K));
  },

  normalizeStats(
    stats: VerifiedPlayerStats | null | undefined
  ): NormalizedPlayerStats {
    if (!stats) {
      return {
        battingNormalized: null,
        bowlingNormalized: null,
        keepingNormalized: null,
        recentFormNormalized: null,
        sampleReliability: 0,
      };
    }

    const reliability = StatNormalizationService.computeSampleReliability(
      stats.matches
    );

    // Batting: blend average (efficiency) + strike rate (tempo) + log-damped runs (experience)
    let battingNormalized: number | null = null;
    const batComponents: { weight: number; val: number }[] = [];
    if (typeof stats.average === 'number' && Number.isFinite(stats.average)) {
      batComponents.push({
        weight: 0.45,
        val: normalizeLinear(stats.average, 14, 52),
      });
    }
    if (typeof stats.strikeRate === 'number' && Number.isFinite(stats.strikeRate)) {
      batComponents.push({
        weight: 0.4,
        val: normalizeLinear(stats.strikeRate, 105, 175),
      });
    }
    if (typeof stats.runs === 'number' && Number.isFinite(stats.runs)) {
      const logRuns = Math.log1p(Math.max(0, stats.runs)) / Math.log1p(4500);
      batComponents.push({
        weight: 0.15,
        val: clamp01(logRuns),
      });
    }
    if (batComponents.length > 0) {
      const totalW = batComponents.reduce((s, c) => s + c.weight, 0);
      const rawBat =
        batComponents.reduce((s, c) => s + c.val * c.weight, 0) / totalW;
      battingNormalized = shrinkTowardPrior(rawBat, reliability);
    }

    // Bowling: blend economy (inverted) + wickets (log-damped) + optional bowling average (inverted)
    let bowlingNormalized: number | null = null;
    const bowlComponents: { weight: number; val: number }[] = [];
    if (typeof stats.economy === 'number' && Number.isFinite(stats.economy)) {
      // Economy 10.5 -> 0.0, Economy 5.8 -> 1.0
      bowlComponents.push({
        weight: 0.5,
        val: normalizeLinear(10.5 - stats.economy, 0, 4.7),
      });
    }
    if (typeof stats.wickets === 'number' && Number.isFinite(stats.wickets)) {
      const logWkts = Math.log1p(Math.max(0, stats.wickets)) / Math.log1p(150);
      bowlComponents.push({
        weight: 0.3,
        val: clamp01(logWkts),
      });
    }
    if (
      typeof stats.bowlingAverage === 'number' &&
      Number.isFinite(stats.bowlingAverage)
    ) {
      bowlComponents.push({
        weight: 0.2,
        val: normalizeLinear(42 - stats.bowlingAverage, 0, 26),
      });
    }
    if (bowlComponents.length > 0) {
      const totalW = bowlComponents.reduce((s, c) => s + c.weight, 0);
      const rawBowl =
        bowlComponents.reduce((s, c) => s + c.val * c.weight, 0) / totalW;
      bowlingNormalized = shrinkTowardPrior(rawBowl, reliability);
    }

    // Keeping: catches + stumpings per match when matches are known
    let keepingNormalized: number | null = null;
    if (
      typeof stats.catches === 'number' ||
      typeof stats.stumpings === 'number'
    ) {
      const dismissals =
        (typeof stats.catches === 'number' ? stats.catches : 0) +
        (typeof stats.stumpings === 'number' ? stats.stumpings * 1.5 : 0);
      const perMatch =
        typeof stats.matches === 'number' && stats.matches > 0
          ? dismissals / stats.matches
          : dismissals / 20;
      const rawKeep = normalizeLinear(perMatch, 0.15, 0.95);
      keepingNormalized = shrinkTowardPrior(rawKeep, reliability);
    }

    const recentFormNormalized =
      typeof stats.recentFormScore === 'number' &&
      Number.isFinite(stats.recentFormScore)
        ? shrinkTowardPrior(clamp01(stats.recentFormScore / 100), reliability, 0.5)
        : null;

    return {
      battingNormalized,
      bowlingNormalized,
      keepingNormalized,
      recentFormNormalized,
      sampleReliability: reliability,
    };
  },
};
