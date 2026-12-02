import type { PlayerCategoryRole } from '@/db/schema';
import type { RoleRequirementConfig } from '@/lib/ai/ai-types';

export interface RoleNeedAssessment {
  roleNeedScores: Record<PlayerCategoryRole, number>;
  paceNeedScore: number;
  spinNeedScore: number;
  missingRoles: PlayerCategoryRole[];
  weakRoles: PlayerCategoryRole[];
  missingWicketkeeper: boolean;
  missingSpinOption: boolean;
  missingPaceOption: boolean;
  insufficientBattingDepth: boolean;
  insufficientBowlingDepth: boolean;
}

function scoreDeficit(current: number, min: number, target: number, max?: number): number {
  if (max !== undefined && current >= max) return 5;
  if (current === 0 && min > 0) return 95;
  if (current < min) {
    return Math.round(65 + ((min - current) / Math.max(1, min)) * 25);
  }
  if (current < target) {
    return Math.round(40 + ((target - current) / Math.max(1, target - min)) * 25);
  }
  return 18;
}

/**
 * RoleRequirementService: evaluates how urgently a franchise needs each cricket role
 * and pace/spin discipline given configurable squad targets.
 */
export const RoleRequirementService = {
  assessRoleNeeds(
    countsByRole: Record<PlayerCategoryRole, number>,
    paceOptions: number,
    spinOptions: number,
    totalBattingOptions: number,
    totalBowlingOptions: number,
    req: RoleRequirementConfig
  ): RoleNeedAssessment {
    const missingWicketkeeper = countsByRole.Wicketkeeper < req.minWicketkeepers;
    const missingSpinOption = spinOptions < req.minSpinners;
    const missingPaceOption = paceOptions < req.minPaceBowlers;
    const insufficientBattingDepth = totalBattingOptions < req.minBattingOptions;
    const insufficientBowlingDepth = totalBowlingOptions < req.minBowlingOptions;

    const paceNeedScore = scoreDeficit(
      paceOptions,
      req.minPaceBowlers,
      req.targetPaceBowlers
    );
    const spinNeedScore = scoreDeficit(
      spinOptions,
      req.minSpinners,
      req.targetSpinners
    );

    const roleNeedScores: Record<PlayerCategoryRole, number> = {
      Batter: scoreDeficit(
        countsByRole.Batter,
        req.minBatters,
        req.targetBatters,
        req.maxBatters
      ),
      Bowler: paceNeedScore,
      Spinner: spinNeedScore,
      'All-rounder': scoreDeficit(
        countsByRole['All-rounder'],
        req.minAllRounders,
        req.targetAllRounders
      ),
      Wicketkeeper: scoreDeficit(
        countsByRole.Wicketkeeper,
        req.minWicketkeepers,
        req.targetWicketkeepers,
        req.maxWicketkeepers
      ),
    };

    const missingRoles: PlayerCategoryRole[] = [];
    const weakRoles: PlayerCategoryRole[] = [];

    const mins: Record<PlayerCategoryRole, number> = {
      Batter: req.minBatters,
      Bowler: req.minPaceBowlers,
      Spinner: req.minSpinners,
      'All-rounder': req.minAllRounders,
      Wicketkeeper: req.minWicketkeepers,
    };

    (Object.keys(countsByRole) as PlayerCategoryRole[]).forEach((role) => {
      if (countsByRole[role] === 0 && mins[role] > 0) {
        missingRoles.push(role);
      } else if (countsByRole[role] < mins[role]) {
        weakRoles.push(role);
      }
    });

    return {
      roleNeedScores,
      paceNeedScore,
      spinNeedScore,
      missingRoles,
      weakRoles,
      missingWicketkeeper,
      missingSpinOption,
      missingPaceOption,
      insufficientBattingDepth,
      insufficientBowlingDepth,
    };
  },
};
