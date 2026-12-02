import type { PlayerCategoryRole } from '@/db/schema';
import type {
  AiDecisionConfig,
  AiFranchiseContext,
  SquadCompositionAnalysis,
} from '@/lib/ai/ai-types';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { classifyBowlingCategory } from '@/lib/ai/player-data-service';
import { RoleRequirementService } from '@/lib/ai/role-requirement-service';

/**
 * SquadAnalysisService: continuously inspects a franchise's current roster,
 * role balance, bowling/batting depth, overseas quota, and spending distribution.
 */
export const SquadAnalysisService = {
  analyzeSquad(
    franchise: AiFranchiseContext,
    configInput?: Partial<AiDecisionConfig>
  ): SquadCompositionAnalysis {
    const config = getAiConfigForDifficulty(franchise.difficulty, configInput);
    const purchased = franchise.purchasedPlayers ?? [];

    const countsByRole: Record<PlayerCategoryRole, number> = {
      Batter: 0,
      Bowler: 0,
      'All-rounder': 0,
      Wicketkeeper: 0,
      Spinner: 0,
    };

    const spentByRoleInr: Record<PlayerCategoryRole, number> = {
      Batter: 0,
      Bowler: 0,
      'All-rounder': 0,
      Wicketkeeper: 0,
      Spinner: 0,
    };

    let paceBowlers = 0;
    let spinners = 0;
    let overseasPlayers = 0;
    let indianPlayers = 0;
    let cappedPlayers = 0;
    let uncappedPlayers = 0;

    for (const p of purchased) {
      countsByRole[p.primaryRole] += 1;
      spentByRoleInr[p.primaryRole] += p.priceInr;

      if (p.isOverseas) overseasPlayers += 1;
      else indianPlayers += 1;

      if (p.isCapped) cappedPlayers += 1;
      else uncappedPlayers += 1;

      const bowlCat = classifyBowlingCategory(p.primaryRole, p.bowlingStyle);
      if (bowlCat === 'pace') paceBowlers += 1;
      else if (bowlCat === 'spin') spinners += 1;
    }

    if (purchased.length === 0 && franchise.overseasCount > 0) {
      overseasPlayers = franchise.overseasCount;
    }

    const totalPlayers = Math.max(purchased.length, franchise.playersPurchased);
    const totalBattingOptions =
      countsByRole.Batter + countsByRole.Wicketkeeper + countsByRole['All-rounder'];
    const totalBowlingOptions = paceBowlers + spinners;

    const req = config.roleRequirements;
    const needs = RoleRequirementService.assessRoleNeeds(
      countsByRole,
      paceBowlers,
      spinners,
      totalBattingOptions,
      totalBowlingOptions,
      req
    );

    const initialPurseInr = Math.max(1, franchise.initialPurseInr);
    const overInvestedRoles: PlayerCategoryRole[] = [];
    (Object.keys(spentByRoleInr) as PlayerCategoryRole[]).forEach((role) => {
      if (spentByRoleInr[role] > Math.floor(initialPurseInr * 0.42)) {
        overInvestedRoles.push(role);
      }
    });

    // Squad flexibility reflects remaining slots + unused overseas headroom
    const overseasHeadroom = Math.max(0, config.maxOverseas - overseasPlayers);
    const slotRatio =
      franchise.remainingSquadSlots / Math.max(1, config.maxSquadSize);
    const overseasRatio = overseasHeadroom / Math.max(1, config.maxOverseas);
    const flexibilityScore = Math.round(
      Math.min(100, slotRatio * 65 + overseasRatio * 35)
    );

    return {
      franchiseId: franchise.franchiseId,
      totalPlayers,
      remainingSlots: franchise.remainingSquadSlots,
      remainingPurseInr: franchise.remainingPurseInr,
      initialPurseInr: franchise.initialPurseInr,
      spentInr: Math.max(0, franchise.initialPurseInr - franchise.remainingPurseInr),
      countsByRole,
      paceBowlers,
      spinners,
      overseasPlayers,
      indianPlayers,
      cappedPlayers,
      uncappedPlayers,
      totalBattingOptions,
      totalBowlingOptions,
      spentByRoleInr,
      missingRoles: needs.missingRoles,
      weakRoles: needs.weakRoles,
      overInvestedRoles,
      insufficientBowlingDepth: needs.insufficientBowlingDepth,
      insufficientBattingDepth: needs.insufficientBattingDepth,
      missingWicketkeeper: needs.missingWicketkeeper,
      missingSpinOption: needs.missingSpinOption,
      missingPaceOption: needs.missingPaceOption,
      flexibilityScore,
      roleNeedScores: needs.roleNeedScores,
      paceNeedScore: needs.paceNeedScore,
      spinNeedScore: needs.spinNeedScore,
    };
  },
};
