import type { PlayerCategoryRole, VerifiedPlayerStats } from '@/db/schema';
import type {
  AiPublicPlayerView,
  BowlingCategory,
  ConfidenceLevel,
  PlayerDataQualityReport,
  StructuredPlayerProfile,
} from '@/lib/ai/ai-types';

const SPIN_STYLE_PATTERN = /spin|break|orthodox|chinaman|googly/i;
const PACE_STYLE_PATTERN = /fast|medium|seam|pace/i;

/**
 * Classifies a player's bowling discipline ('pace' | 'spin' | 'none') strictly from
 * verified primaryRole and bowlingStyle metadata.
 */
export function classifyBowlingCategory(
  primaryRole: PlayerCategoryRole,
  bowlingStyle?: string | null
): BowlingCategory {
  if (primaryRole === 'Spinner') return 'spin';
  if (primaryRole === 'Bowler') return 'pace';
  if (!bowlingStyle) return 'none';
  if (SPIN_STYLE_PATTERN.test(bowlingStyle)) return 'spin';
  if (PACE_STYLE_PATTERN.test(bowlingStyle)) return 'pace';
  return 'none';
}

function getRelevantStatKeysForRole(role: PlayerCategoryRole): string[] {
  switch (role) {
    case 'Batter':
      return ['matches', 'runs', 'average', 'strikeRate'];
    case 'Bowler':
    case 'Spinner':
      return ['matches', 'wickets', 'economy'];
    case 'All-rounder':
      return ['matches', 'runs', 'average', 'strikeRate', 'wickets', 'economy'];
    case 'Wicketkeeper':
      return ['matches', 'runs', 'average', 'strikeRate', 'catches', 'stumpings'];
  }
}

function hasAnyNumericStat(stats: VerifiedPlayerStats | null | undefined): boolean {
  if (!stats) return false;
  return (
    typeof stats.matches === 'number' ||
    typeof stats.runs === 'number' ||
    typeof stats.average === 'number' ||
    typeof stats.strikeRate === 'number' ||
    typeof stats.wickets === 'number' ||
    typeof stats.economy === 'number' ||
    typeof stats.catches === 'number' ||
    typeof stats.stumpings === 'number'
  );
}

/**
 * Audits available vs missing statistics transparently without inventing missing values.
 */
export function assessPlayerDataQuality(
  player: AiPublicPlayerView
): PlayerDataQualityReport {
  const availableFields: string[] = [
    'primaryRole',
    'basePrice',
    'priceTier',
    'cappedStatus',
    'nationality',
  ];
  if (player.battingStyle) availableFields.push('battingStyle');
  if (player.bowlingStyle) availableFields.push('bowlingStyle');
  if (typeof player.age === 'number') availableFields.push('age');

  const missingFields: string[] = [];
  if (typeof player.age !== 'number') missingFields.push('age');

  const stats = player.stats ?? null;
  const relevantKeys = getRelevantStatKeysForRole(player.primaryRole);
  const statSource =
    stats?.source && stats.source.trim().length > 0 ? stats.source.trim() : null;
  const verifiedAt =
    stats?.verifiedAt && stats.verifiedAt.trim().length > 0
      ? stats.verifiedAt.trim()
      : null;

  let presentRelevantStats = 0;
  for (const key of relevantKeys) {
    const val = stats ? (stats as Record<string, unknown>)[key] : undefined;
    if (typeof val === 'number' && Number.isFinite(val)) {
      presentRelevantStats += 1;
      availableFields.push(`stats.${key}`);
    } else {
      missingFields.push(`stats.${key}`);
    }
  }

  if (typeof stats?.recentFormScore === 'number') {
    availableFields.push('stats.recentFormScore');
  } else {
    missingFields.push('stats.recentFormScore');
  }

  if (!statSource) {
    missingFields.push('stats.source');
  }

  const hasStatsNumbers = hasAnyNumericStat(stats);
  const hasVerifiedStats = hasStatsNumbers && Boolean(statSource);
  const matchesSample =
    typeof stats?.matches === 'number' && Number.isFinite(stats.matches)
      ? Math.max(0, stats.matches)
      : null;

  // Catalog metadata accounts for 0.35 completeness; verified role stats + source/form account for 0.65
  const catalogScore = 0.35;
  const statsFraction =
    relevantKeys.length > 0 ? presentRelevantStats / relevantKeys.length : 0;
  const sourceBonus = statSource ? 0.1 : 0;
  const formBonus = typeof stats?.recentFormScore === 'number' ? 0.05 : 0;
  const completeness = Number(
    Math.min(1, catalogScore + statsFraction * 0.5 + sourceBonus + formBonus).toFixed(2)
  );

  let confidenceLevel: ConfidenceLevel = 'low';
  if (hasVerifiedStats && completeness >= 0.72 && (matchesSample ?? 0) >= 15) {
    confidenceLevel = 'high';
  } else if (hasStatsNumbers && completeness >= 0.5 && (matchesSample ?? 0) >= 5) {
    confidenceLevel = 'medium';
  }

  return {
    completeness,
    confidenceLevel,
    hasVerifiedStats,
    statSource,
    verifiedAt,
    format: stats?.format ?? null,
    seasonRange: stats?.seasonRange ?? null,
    matchesSample,
    availableFields,
    missingFields,
  };
}

/**
 * PlayerDataService: converts raw player records into structured, audited profiles.
 */
export const PlayerDataService = {
  buildStructuredProfile(player: AiPublicPlayerView): StructuredPlayerProfile {
    const bowlingCategory = classifyBowlingCategory(
      player.primaryRole,
      player.bowlingStyle
    );
    const dataQuality = assessPlayerDataQuality(player);
    const isPrimaryWicketkeeper = player.primaryRole === 'Wicketkeeper';
    const stumpings = player.stats?.stumpings ?? 0;
    const isBackupWicketkeeperCandidate =
      !isPrimaryWicketkeeper &&
      player.primaryRole === 'Batter' &&
      typeof stumpings === 'number' &&
      stumpings > 0;

    return {
      player,
      bowlingCategory,
      canBowl:
        bowlingCategory !== 'none' ||
        player.primaryRole === 'Bowler' ||
        player.primaryRole === 'Spinner' ||
        player.primaryRole === 'All-rounder',
      isPrimaryWicketkeeper,
      isBackupWicketkeeperCandidate,
      isLeftHandBatter:
        typeof player.battingStyle === 'string' &&
        /left/i.test(player.battingStyle),
      dataQuality,
    };
  },
};
