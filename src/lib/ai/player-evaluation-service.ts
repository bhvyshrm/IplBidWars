import crypto from 'node:crypto';
import type {
  AiDecisionConfig,
  AiPublicPlayerView,
  PlayerEvaluationResult,
} from '@/lib/ai/ai-types';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { PlayerDataService } from '@/lib/ai/player-data-service';
import { StatNormalizationService } from '@/lib/ai/stat-normalization-service';

const EVALUATION_CACHE_MAX = 1000;
const evaluationCache = new Map<string, PlayerEvaluationResult>();

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function buildCacheKey(
  player: AiPublicPlayerView,
  config: AiDecisionConfig
): string {
  const statsFingerprint = player.stats ? JSON.stringify(player.stats) : 'none';
  const weightsFingerprint = JSON.stringify(config.weights);
  const raw = `${player.playerId}|${config.configVersion}|${player.basePriceCrores}|${player.isCapped}|${player.bowlingStyle ?? ''}|${player.auctionTier ?? ''}|${player.playerRating ?? ''}|${statsFingerprint}|${weightsFingerprint}`;
  return crypto.createHash('sha1').update(raw).digest('hex');
}

function getCatalogTierBaseline(player: AiPublicPlayerView): number {
  if (typeof player.playerRating === 'number' && Number.isFinite(player.playerRating)) {
    return clampScore(player.playerRating);
  }
  let baseline =
    player.basePriceCrores >= 2.0
      ? 72
      : player.basePriceCrores >= 1.0
      ? 57
      : 42;
  if (player.isCapped) {
    baseline += 8;
  }
  return clampScore(baseline);
}

/**
 * PlayerEvaluationService: computes deterministic, session-independent cricket player quality
 * evaluations using verified statistics (when present) or transparent catalog metadata (when absent).
 */
export const PlayerEvaluationService = {
  clearCache(): void {
    evaluationCache.clear();
  },

  evaluatePlayer(
    player: AiPublicPlayerView,
    configInput?: Partial<AiDecisionConfig>
  ): PlayerEvaluationResult {
    const config = getAiConfigForDifficulty(
      configInput?.difficulty ?? 'medium',
      configInput
    );
    const cacheKey = buildCacheKey(player, config);
    const cached = evaluationCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const profile = PlayerDataService.buildStructuredProfile(player);
    const norm = StatNormalizationService.normalizeStats(player.stats);
    const catalogBaseline = getCatalogTierBaseline(player);

    // 1. Discipline scores (0-100)
    const battingScore =
      norm.battingNormalized !== null
        ? clampScore(norm.battingNormalized * 100)
        : player.primaryRole === 'Batter'
        ? catalogBaseline
        : player.primaryRole === 'All-rounder' ||
          player.primaryRole === 'Wicketkeeper'
        ? clampScore(catalogBaseline - 6)
        : clampScore(catalogBaseline * 0.3);

    const bowlingScore =
      norm.bowlingNormalized !== null
        ? clampScore(norm.bowlingNormalized * 100)
        : player.primaryRole === 'Bowler' || player.primaryRole === 'Spinner'
        ? catalogBaseline
        : player.primaryRole === 'All-rounder'
        ? clampScore(catalogBaseline - 6)
        : profile.canBowl
        ? clampScore(catalogBaseline * 0.42)
        : 10;

    const wicketkeepingScore = profile.isPrimaryWicketkeeper
      ? norm.keepingNormalized !== null
        ? clampScore(norm.keepingNormalized * 100)
        : catalogBaseline
      : profile.isBackupWicketkeeperCandidate
      ? 48
      : 0;

    // True two-way all-rounders earn a dual-discipline synergy bonus proportional to their weaker skill
    const dualDisciplineBonus =
      player.primaryRole === 'All-rounder' &&
      Math.min(battingScore, bowlingScore) >= 40
        ? Math.min(18, Math.round(Math.min(battingScore, bowlingScore) * 0.25))
        : 0;

    const allRoundScore =
      player.primaryRole === 'All-rounder'
        ? clampScore(battingScore * 0.5 + bowlingScore * 0.5 + dualDisciplineBonus)
        : profile.canBowl && player.primaryRole === 'Batter'
        ? clampScore(battingScore * 0.65 + bowlingScore * 0.35)
        : 20;

    // 2. Versatility score (0-100)
    let versatilityScore = 30;
    if (player.primaryRole === 'All-rounder') {
      versatilityScore = 85;
    } else if (profile.isPrimaryWicketkeeper) {
      versatilityScore = 70;
    } else if (profile.canBowl && player.primaryRole === 'Batter') {
      versatilityScore = 62;
    } else if (profile.isBackupWicketkeeperCandidate) {
      versatilityScore = 60;
    } else if (player.primaryRole === 'Spinner' || player.primaryRole === 'Bowler') {
      versatilityScore = 40;
    }
    if (profile.isLeftHandBatter && player.primaryRole !== 'Bowler' && player.primaryRole !== 'Spinner') {
      versatilityScore = clampScore(versatilityScore + 8);
    }

    // 3. IPL suitability score (0-100): Indian capped/uncapped slot flexibility + proven tier
    let iplSuitabilityScore = catalogBaseline;
    if (!player.isOverseas) {
      iplSuitabilityScore += 10; // Domestic Indian player doesn't consume scarce 8-overseas quota
    }
    if (player.isCapped) {
      iplSuitabilityScore += 6;
    }
    if (profile.bowlingCategory === 'spin' || profile.isPrimaryWicketkeeper) {
      iplSuitabilityScore += 4;
    }
    iplSuitabilityScore = clampScore(iplSuitabilityScore);

    // 4. Role suitability (how strongly this player covers their listed primary role)
    const roleSuitability =
      player.primaryRole === 'Batter'
        ? battingScore
        : player.primaryRole === 'Bowler' || player.primaryRole === 'Spinner'
        ? bowlingScore
        : player.primaryRole === 'Wicketkeeper'
        ? clampScore(wicketkeepingScore * 0.55 + battingScore * 0.45)
        : allRoundScore;

    // 5. Recent form: strictly null when verified recent form stats do not exist
    const recentFormScore =
      norm.recentFormNormalized !== null
        ? clampScore(norm.recentFormNormalized * 100)
        : null;

    // 6. Risk / uncertainty score (higher = less statistical certainty / smaller sample)
    const missingPenalty = (1 - profile.dataQuality.completeness) * (typeof player.playerRating === 'number' ? 18 : 65);
    const samplePenalty =
      profile.dataQuality.matchesSample !== null
        ? (1 - norm.sampleReliability) * 35
        : typeof player.playerRating === 'number'
          ? 6
          : 22;
    const uncappedVariance = player.isCapped ? 0 : 10;
    const riskScore = clampScore(missingPenalty + samplePenalty + uncappedVariance);

    // 7. Intrinsic overall cricket quality score (separated from session scarcity & franchise fit)
    const effectivePerformance =
      profile.dataQuality.hasVerifiedStats
        ? clampScore(roleSuitability * 0.65 + catalogBaseline * 0.35)
        : catalogBaseline;

    const effectiveRecent =
      recentFormScore !== null ? recentFormScore : effectivePerformance;

    const intrinsicWeightSum =
      config.weights.overallPerformance +
      config.weights.recentPerformance +
      config.weights.iplSuitability +
      config.weights.versatility +
      config.weights.riskAndUncertainty;

    const rawWeighted =
      (effectivePerformance * config.weights.overallPerformance +
        effectiveRecent * config.weights.recentPerformance +
        iplSuitabilityScore * config.weights.iplSuitability +
        versatilityScore * config.weights.versatility +
        (100 - riskScore) * config.weights.riskAndUncertainty) /
      Math.max(0.01, intrinsicWeightSum);

    const overallQualityScore = clampScore(rawWeighted);

    const strengths: string[] = [];
    const concerns: string[] = [];

    if (player.isCapped) {
      strengths.push('Capped pedigree');
    } else {
      concerns.push('Uncapped profile');
    }
    if (!player.isOverseas) {
      strengths.push('Indian domestic slot (no overseas cap impact)');
    } else {
      concerns.push('Uses 1 overseas slot');
    }
    if (profile.bowlingCategory === 'pace') {
      strengths.push(
        player.bowlingStyle ? `Pace option (${player.bowlingStyle})` : 'Pace bowling'
      );
    } else if (profile.bowlingCategory === 'spin') {
      strengths.push(
        player.bowlingStyle ? `Spin option (${player.bowlingStyle})` : 'Spin bowling'
      );
    }
    if (profile.isPrimaryWicketkeeper) {
      strengths.push('Frontline wicketkeeper');
    }
    if (player.primaryRole === 'All-rounder') {
      strengths.push('Dual batting & bowling balance');
    }
    if (!profile.dataQuality.hasVerifiedStats) {
      concerns.push('Match statistics unavailable (catalog-tier evaluation)');
    } else if ((profile.dataQuality.matchesSample ?? 0) < 10) {
      concerns.push(
        `Small verified sample (${profile.dataQuality.matchesSample} matches)`
      );
    }

    const explanation = profile.dataQuality.hasVerifiedStats
      ? `Evaluated using verified ${profile.dataQuality.statSource} stats (${profile.dataQuality.matchesSample ?? '?'} matches) and ${player.priceTier} tier profile (${profile.dataQuality.confidenceLevel} confidence).`
      : `Evaluated from verified catalog metadata (${player.priceTier} tier, ${player.isCapped ? 'Capped' : 'Uncapped'} ${player.primaryRole}); match stats unavailable (${profile.dataQuality.confidenceLevel} confidence).`;

    const result: PlayerEvaluationResult = {
      playerId: player.playerId,
      configVersion: config.configVersion,
      overallQualityScore,
      battingScore,
      bowlingScore,
      allRoundScore,
      wicketkeepingScore,
      roleSuitability,
      recentFormScore,
      iplSuitabilityScore,
      versatilityScore,
      riskScore,
      dataCompleteness: profile.dataQuality.completeness,
      confidenceLevel: profile.dataQuality.confidenceLevel,
      bowlingCategory: profile.bowlingCategory,
      strengths,
      concerns,
      explanation,
    };

    if (evaluationCache.size >= EVALUATION_CACHE_MAX) {
      const oldestKey = evaluationCache.keys().next().value;
      if (oldestKey) evaluationCache.delete(oldestKey);
    }
    evaluationCache.set(cacheKey, result);

    return result;
  },
};
