import type { AiDifficulty } from '@/db/schema';
import {
  DEFAULT_MAX_SQUAD_SIZE,
  DEFAULT_MIN_SQUAD_SIZE,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import type {
  AiDecisionConfig,
  EvaluationWeightsConfig,
  RoleRequirementConfig,
} from '@/lib/ai/ai-types';

export const EVALUATION_CONFIG_VERSION = 'cricket-eval-v2';

/**
 * Default Phase 3+4 evaluation factor weights:
 * - Overall cricket performance (25%)
 * - Recent performance (15%)
 * - IPL suitability (15%)
 * - Squad role requirement (15%)
 * - Versatility (10%)
 * - Player scarcity (10%)
 * - Franchise strategy fit (5%)
 * - Risk and uncertainty (5%)
 */
export const DEFAULT_EVALUATION_WEIGHTS: EvaluationWeightsConfig = {
  overallPerformance: 0.25,
  recentPerformance: 0.15,
  iplSuitability: 0.15,
  squadRoleRequirement: 0.15,
  versatility: 0.1,
  playerScarcity: 0.1,
  franchiseStrategyFit: 0.05,
  riskAndUncertainty: 0.05,
};

export const DEFAULT_ROLE_REQUIREMENTS: RoleRequirementConfig = {
  minBatters: 4,
  targetBatters: 6,
  maxBatters: 8,
  minPaceBowlers: 3,
  targetPaceBowlers: 5,
  minSpinners: 2,
  targetSpinners: 3,
  minAllRounders: 2,
  targetAllRounders: 4,
  minWicketkeepers: 1,
  targetWicketkeepers: 2,
  maxWicketkeepers: 3,
  minBowlingOptions: 6,
  minBattingOptions: 7,
};

const DIFFICULTY_PRESETS: Record<AiDifficulty, AiDecisionConfig> = {
  easy: {
    configVersion: EVALUATION_CONFIG_VERSION,
    difficulty: 'easy',
    reserveBudgetPerRequiredSlotLakhs: 45,
    maxWillingnessMultiplier: 2.8,
    minSquadSize: DEFAULT_MIN_SQUAD_SIZE,
    maxSquadSize: DEFAULT_MAX_SQUAD_SIZE,
    maxOverseas: MAX_OVERSEAS_PLAYERS,
    interestThreshold: 30,
    responseDelayMinMs: 1050,
    responseDelayMaxMs: 1650,
    maxSinglePlayerCapCrores: 18.0,
    evaluationPrecision: 0.55,
    squadPlanningHorizon: 0.35,
    scarcityAwareness: 0.25,
    budgetReserveAccuracy: 0.5,
    alternativeConsideration: 0.2,
    riskSensitivity: 0.35,
    decisionNoiseBand: 9,
    weights: DEFAULT_EVALUATION_WEIGHTS,
    roleRequirements: DEFAULT_ROLE_REQUIREMENTS,
  },
  medium: {
    configVersion: EVALUATION_CONFIG_VERSION,
    difficulty: 'medium',
    reserveBudgetPerRequiredSlotLakhs: 50,
    maxWillingnessMultiplier: 3.8,
    minSquadSize: DEFAULT_MIN_SQUAD_SIZE,
    maxSquadSize: DEFAULT_MAX_SQUAD_SIZE,
    maxOverseas: MAX_OVERSEAS_PLAYERS,
    interestThreshold: 26,
    responseDelayMinMs: 850,
    responseDelayMaxMs: 1450,
    maxSinglePlayerCapCrores: 26.0,
    evaluationPrecision: 0.85,
    squadPlanningHorizon: 0.78,
    scarcityAwareness: 0.75,
    budgetReserveAccuracy: 0.85,
    alternativeConsideration: 0.65,
    riskSensitivity: 0.8,
    decisionNoiseBand: 3,
    weights: DEFAULT_EVALUATION_WEIGHTS,
    roleRequirements: DEFAULT_ROLE_REQUIREMENTS,
  },
  hard: {
    configVersion: EVALUATION_CONFIG_VERSION,
    difficulty: 'hard',
    reserveBudgetPerRequiredSlotLakhs: 55,
    maxWillingnessMultiplier: 4.8,
    minSquadSize: DEFAULT_MIN_SQUAD_SIZE,
    maxSquadSize: DEFAULT_MAX_SQUAD_SIZE,
    maxOverseas: MAX_OVERSEAS_PLAYERS,
    interestThreshold: 22,
    responseDelayMinMs: 700,
    responseDelayMaxMs: 1250,
    maxSinglePlayerCapCrores: 28.0,
    evaluationPrecision: 1.0,
    squadPlanningHorizon: 1.0,
    scarcityAwareness: 1.0,
    budgetReserveAccuracy: 1.0,
    alternativeConsideration: 1.0,
    riskSensitivity: 1.0,
    decisionNoiseBand: 0,
    weights: DEFAULT_EVALUATION_WEIGHTS,
    roleRequirements: DEFAULT_ROLE_REQUIREMENTS,
  },
};

/**
 * Resolves a configurable AI decision parameter set for a difficulty level,
 * allowing optional per-session or test overrides without hardcoding franchise strategies.
 */
export function getAiConfigForDifficulty(
  difficulty: AiDifficulty | string | null | undefined,
  overrides?: Partial<AiDecisionConfig>
): AiDecisionConfig {
  const normalized: AiDifficulty =
    difficulty === 'easy' || difficulty === 'hard' ? difficulty : 'medium';
  const base = DIFFICULTY_PRESETS[normalized];
  return {
    ...base,
    ...overrides,
    difficulty: normalized,
    weights: {
      ...base.weights,
      ...(overrides?.weights ?? {}),
    },
    roleRequirements: {
      ...base.roleRequirements,
      ...(overrides?.roleRequirements ?? {}),
    },
  };
}
