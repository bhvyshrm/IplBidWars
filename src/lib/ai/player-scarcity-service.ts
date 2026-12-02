import type { PlayerCategoryRole } from '@/db/schema';
import type {
  AiPublicPlayerView,
  PlayerScarcityAnalysis,
  RemainingPoolSummary,
} from '@/lib/ai/ai-types';
import { classifyBowlingCategory } from '@/lib/ai/player-data-service';

export interface RemainingPoolPlayerEntry {
  playerId: string;
  primaryRole: PlayerCategoryRole;
  bowlingStyle: string | null;
  isOverseas: boolean;
  isCapped: boolean;
}

/**
 * PlayerScarcityService: summarizes remaining available players in the session
 * and evaluates role/discipline scarcity without altering intrinsic player quality.
 */
export const PlayerScarcityService = {
  summarizeRemainingPool(
    entries: readonly RemainingPoolPlayerEntry[]
  ): RemainingPoolSummary {
    const byRole: Record<PlayerCategoryRole, number> = {
      Batter: 0,
      Bowler: 0,
      'All-rounder': 0,
      Wicketkeeper: 0,
      Spinner: 0,
    };
    let paceBowlers = 0;
    let spinners = 0;
    let overseasRemaining = 0;
    let indianRemaining = 0;
    let cappedRemaining = 0;

    for (const p of entries) {
      byRole[p.primaryRole] += 1;
      const bowlCat = classifyBowlingCategory(p.primaryRole, p.bowlingStyle);
      if (bowlCat === 'pace') paceBowlers += 1;
      else if (bowlCat === 'spin') spinners += 1;
      if (p.isOverseas) overseasRemaining += 1;
      else indianRemaining += 1;
      if (p.isCapped) cappedRemaining += 1;
    }

    return {
      totalRemaining: entries.length,
      byRole,
      paceBowlers,
      spinners,
      overseasRemaining,
      indianRemaining,
      cappedRemaining,
    };
  },

  assessPlayerScarcity(
    player: AiPublicPlayerView,
    pool?: RemainingPoolSummary | null
  ): PlayerScarcityAnalysis {
    if (!pool || pool.totalRemaining === 0) {
      return {
        roleRemainingCount: 10,
        paceRemainingCount: 10,
        spinRemainingCount: 10,
        relevantAlternativesCount: 10,
        scarcityScore: 45,
        isRoleScarce: false,
        reason: 'Remaining pool summary unavailable; using neutral scarcity baseline.',
      };
    }

    const bowlCat = classifyBowlingCategory(
      player.primaryRole,
      player.bowlingStyle
    );
    const roleRemainingCount = pool.byRole[player.primaryRole] ?? 0;
    const paceRemainingCount = pool.paceBowlers;
    const spinRemainingCount = pool.spinners;

    // Count remaining alternatives excluding the current player on the block
    const rawRelevant =
      player.primaryRole === 'Spinner'
        ? spinRemainingCount
        : player.primaryRole === 'Bowler'
        ? paceRemainingCount
        : roleRemainingCount;
    const relevantAlternativesCount = Math.max(0, rawRelevant - 1);

    let scarcityScore = 25;
    if (relevantAlternativesCount <= 2) {
      scarcityScore = 92;
    } else if (relevantAlternativesCount <= 5) {
      scarcityScore = 76;
    } else if (relevantAlternativesCount <= 10) {
      scarcityScore = 60;
    } else if (relevantAlternativesCount <= 18) {
      scarcityScore = 42;
    } else {
      scarcityScore = 24;
    }

    if (player.primaryRole === 'Wicketkeeper' && relevantAlternativesCount <= 8) {
      scarcityScore = Math.min(100, scarcityScore + 10);
    }
    if (bowlCat === 'spin' && spinRemainingCount <= 6) {
      scarcityScore = Math.min(100, scarcityScore + 8);
    }
    if (player.isCapped && !player.isOverseas && pool.indianRemaining <= 25) {
      scarcityScore = Math.min(100, scarcityScore + 6);
    }

    const isRoleScarce = relevantAlternativesCount <= 6 || scarcityScore >= 70;
    const reason = isRoleScarce
      ? `Only ${relevantAlternativesCount} ${player.primaryRole.toLowerCase()} alternatives remain in upcoming sets.`
      : `${relevantAlternativesCount} ${player.primaryRole.toLowerCase()} alternatives remain in upcoming sets.`;

    return {
      roleRemainingCount,
      paceRemainingCount,
      spinRemainingCount,
      relevantAlternativesCount,
      scarcityScore,
      isRoleScarce,
      reason,
    };
  },
};
