import type {
  AiDifficulty,
  FranchiseSessionStrategy,
  PlayerAuctionTier,
  PlayerCategoryRole,
  SessionAiStrategyState,
  VerifiedPlayerStats,
} from '@/db/schema';
import type { FranchiseOpeningStyle } from '@/lib/ai/franchise-hints';

export type ConfidenceLevel = 'low' | 'medium' | 'high';
export type BowlingCategory = 'pace' | 'spin' | 'none';
export type PriorityTier = 'critical_need' | 'high_fit' | 'useful_depth' | 'low_fit';
export type AiResponseStyle = 'quick' | 'normal' | 'deliberate';
export type ExpectedRoleContribution =
  | 'core_starter'
  | 'key_specialist'
  | 'squad_depth'
  | 'redundant';

export interface FranchisePersonalityProfile {
  personalityId: string;
  franchiseId: string;
  configVersion: string;
  personalityName: string;
  shortDescription: string;
  strategicTendencies: string[];
  typicalPriorities: string[];
  responseStyle: AiResponseStyle;
  /** Normalized 0-100 strategic weights */
  aggression: number;
  riskTolerance: number;
  experiencePreference: number;
  youngPlayerPreference: number;
  battingPriority: number;
  bowlingPriority: number;
  spinPriority: number;
  pacePriority: number;
  allRounderPriority: number;
  wicketkeeperPriority: number;
  versatilityPreference: number;
  budgetConservatism: number;
  scarcitySensitivity: number;
  indianCorePreference: number;
  impactPlayerPreference: number;
  marqueeAppetite?: number;
  rivalryAffinity?: number;
  overseasBalancePreference?: number;
  purseConservationBias?: number;
  openingStyle?: FranchiseOpeningStyle;
  preferredRoles?: PlayerCategoryRole[];
  signatureCandidateNames?: string[];
}

export interface PublicFranchisePersonalityInfo {
  personalityId: string;
  franchiseId: string;
  personalityName: string;
  shortDescription: string;
  strategicTendencies: string[];
  typicalPriorities: string[];
  responseStyle: AiResponseStyle;
  isFictionalProfile: true;
}

export interface EvaluationWeightsConfig {
  overallPerformance: number; // default 0.25
  recentPerformance: number; // default 0.15
  iplSuitability: number; // default 0.15
  squadRoleRequirement: number; // default 0.15
  versatility: number; // default 0.10
  playerScarcity: number; // default 0.10
  franchiseStrategyFit: number; // default 0.05
  riskAndUncertainty: number; // default 0.05
}

export interface RoleRequirementConfig {
  minBatters: number;
  targetBatters: number;
  maxBatters: number;
  minPaceBowlers: number;
  targetPaceBowlers: number;
  minSpinners: number;
  targetSpinners: number;
  minAllRounders: number;
  targetAllRounders: number;
  minWicketkeepers: number;
  targetWicketkeepers: number;
  maxWicketkeepers: number;
  minBowlingOptions: number; // pace + spin + bowling all-rounders
  minBattingOptions: number; // batters + wicketkeepers + all-rounders
}

export interface AiDecisionConfig {
  configVersion: string;
  difficulty: AiDifficulty;
  /** Minimum reserve in Lakhs kept per remaining slot needed to reach minSquadSize. */
  reserveBudgetPerRequiredSlotLakhs: number;
  /** Maximum multiplier applied to base price when computing max willingness to pay. */
  maxWillingnessMultiplier: number;
  /** Minimum squad target used for reserve budgeting and squad-fill priority. */
  minSquadSize: number;
  /** Maximum squad limit enforced by auction rules. */
  maxSquadSize: number;
  /** Maximum overseas players allowed in a squad. */
  maxOverseas: number;
  /** Minimum evaluation/value score (0-100) required to bid. */
  interestThreshold: number;
  /** Minimum server delay before executing an AI turn (ms). */
  responseDelayMinMs: number;
  /** Maximum server delay before executing an AI turn (ms). */
  responseDelayMaxMs: number;
  /** Hard absolute cap in Crores per single player bid ceiling. */
  maxSinglePlayerCapCrores: number;
  /** Difficulty strategic precision controls (0-1) — never alters rules or budgets */
  evaluationPrecision: number;
  squadPlanningHorizon: number;
  scarcityAwareness: number;
  budgetReserveAccuracy: number;
  alternativeConsideration: number;
  riskSensitivity: number;
  /** Deterministic evaluation dispersion band reflecting casual vs disciplined consistency */
  decisionNoiseBand: number;
  /** Configurable factor weights for Phase 3 cricket evaluation + franchise valuation. */
  weights: EvaluationWeightsConfig;
  /** Configurable squad-balance targets. */
  roleRequirements: RoleRequirementConfig;
}

export interface AiPublicPlayerView {
  playerId: string;
  playerCode?: string | null;
  fullName: string;
  setCode: string;
  playerTier?: string;
  nationality?: string;
  priceTier: string;
  primaryRole: PlayerCategoryRole;
  battingStyle?: string;
  bowlingStyle?: string | null;
  isCapped: boolean;
  isOverseas: boolean;
  age?: number | null;
  basePriceCrores: number;
  basePriceInr: number;
  stats?: VerifiedPlayerStats | null;
  auctionTier?: PlayerAuctionTier;
  playerRating?: number;
  reputationScore?: number;
  battingImpact?: number;
  bowlingImpact?: number;
  allRoundValue?: number;
  consistencyScore?: number;
  roleScarcity?: number;
  expectedAuctionValue?: number;
  minimumCompetitiveValue?: number;
  maximumCompetitiveValue?: number;
}

export interface PlayerDataQualityReport {
  completeness: number; // 0..1
  confidenceLevel: ConfidenceLevel;
  hasVerifiedStats: boolean;
  statSource: string | null;
  verifiedAt: string | null;
  format: string | null;
  seasonRange: string | null;
  matchesSample: number | null;
  availableFields: string[];
  missingFields: string[];
}

export interface StructuredPlayerProfile {
  player: AiPublicPlayerView;
  bowlingCategory: BowlingCategory;
  canBowl: boolean;
  isPrimaryWicketkeeper: boolean;
  isBackupWicketkeeperCandidate: boolean;
  isLeftHandBatter: boolean;
  dataQuality: PlayerDataQualityReport;
}

export interface NormalizedPlayerStats {
  battingNormalized: number | null; // 0..1
  bowlingNormalized: number | null; // 0..1
  keepingNormalized: number | null; // 0..1
  recentFormNormalized: number | null; // 0..1
  sampleReliability: number; // 0..1 shrinkage factor
}

export interface PlayerEvaluationResult {
  playerId: string;
  configVersion: string;
  overallQualityScore: number; // 0..100 (session-independent)
  battingScore: number; // 0..100
  bowlingScore: number; // 0..100
  allRoundScore: number; // 0..100
  wicketkeepingScore: number; // 0..100
  roleSuitability: number; // 0..100
  recentFormScore: number | null; // null if verified recent stats unavailable
  iplSuitabilityScore: number; // 0..100
  versatilityScore: number; // 0..100
  riskScore: number; // 0..100 (higher = more uncertainty/risk)
  dataCompleteness: number; // 0..1
  confidenceLevel: ConfidenceLevel;
  bowlingCategory: BowlingCategory;
  strengths: string[];
  concerns: string[];
  explanation: string;
}

export interface PurchasedPlayerDetail {
  playerId: string;
  primaryRole: PlayerCategoryRole;
  bowlingStyle: string | null;
  isOverseas: boolean;
  isCapped: boolean;
  priceInr: number;
}

export interface AiFranchiseContext {
  franchiseId: string;
  shortName: string;
  participantId: string;
  aiIdentifier: string;
  difficulty: AiDifficulty;
  participantStatus: string;
  remainingPurseInr: number;
  initialPurseInr: number;
  playersPurchased: number;
  remainingSquadSlots: number;
  overseasCount: number;
  purchasedPlayers?: PurchasedPlayerDetail[];
  sessionStrategy?: FranchiseSessionStrategy | null;
}

export interface SquadCompositionAnalysis {
  franchiseId: string;
  totalPlayers: number;
  remainingSlots: number;
  remainingPurseInr: number;
  initialPurseInr: number;
  spentInr: number;
  countsByRole: Record<PlayerCategoryRole, number>;
  paceBowlers: number;
  spinners: number;
  overseasPlayers: number;
  indianPlayers: number;
  cappedPlayers: number;
  uncappedPlayers: number;
  totalBattingOptions: number;
  totalBowlingOptions: number;
  spentByRoleInr: Record<PlayerCategoryRole, number>;
  missingRoles: PlayerCategoryRole[];
  weakRoles: PlayerCategoryRole[];
  overInvestedRoles: PlayerCategoryRole[];
  insufficientBowlingDepth: boolean;
  insufficientBattingDepth: boolean;
  missingWicketkeeper: boolean;
  missingSpinOption: boolean;
  missingPaceOption: boolean;
  flexibilityScore: number; // 0..100
  roleNeedScores: Record<PlayerCategoryRole, number>; // 0..100
  paceNeedScore: number; // 0..100
  spinNeedScore: number; // 0..100
}

export interface RemainingPoolSummary {
  totalRemaining: number;
  byRole: Record<PlayerCategoryRole, number>;
  paceBowlers: number;
  spinners: number;
  overseasRemaining: number;
  indianRemaining: number;
  cappedRemaining: number;
}

export interface PlayerScarcityAnalysis {
  roleRemainingCount: number;
  paceRemainingCount: number;
  spinRemainingCount: number;
  relevantAlternativesCount: number;
  scarcityScore: number; // 0..100
  isRoleScarce: boolean;
  reason: string;
}

export interface BudgetPlanResult {
  remainingPurseInr: number;
  remainingSlots: number;
  requiredSlotsToMin: number;
  protectedReserveInr: number;
  spendableBudgetInr: number;
  maxAffordableForLotInr: number;
  recommendedMaxForPlayerInr: number;
  canCompleteMinSquad: boolean;
  pursePressure: 'low' | 'moderate' | 'high' | 'critical';
}

export interface FranchisePlayerValuation {
  generalPlayerQuality: number; // 0..100
  franchiseSpecificValue: number; // 0..100
  personalityPreferenceScore: number; // 0..100
  squadFitScore: number; // 0..100
  maxWillingnessInr: number; // exact integer INR
  maxWillingnessCrores: number;
  expectedRoleContribution: ExpectedRoleContribution;
  budgetImpactPct: number; // 0..100
  squadBalanceImprovement: number; // -20..+40
  priorityTier: PriorityTier;
}

export interface DecisionExplanationFactor {
  label: string;
  impact: 'positive' | 'negative' | 'neutral';
  detail: string;
}

export interface DecisionExplanation {
  headline: string;
  reasons: string[];
  factors: DecisionExplanationFactor[];
}

export interface AiLotContext {
  currentBidCrores: number | null;
  currentBidInr: number | null;
  leadingFranchiseId: string | null;
  passedFranchiseIds: string[];
  nextValidBidCrores: number;
  nextValidBidInr: number;
  activeCompetitorCount?: number;
  biddersInLot?: string[];
  bidCountInLot?: number;
  sessionStrategyState?: SessionAiStrategyState | null;
  sessionId?: string;
  allFranchisesSummary?: Array<{
    franchiseId: string;
    remainingPurseInr: number;
    remainingSquadSlots: number;
    overseasCount: number;
    isActive: boolean;
  }>;
}

export interface AiPlayerEvaluation {
  interestScore: number;
  maxWillingnessCrores: number;
  maxWillingnessInr: number;
  spendableBudgetInr: number;
  reservedBudgetInr: number;
  reasons: string[];
}

export type AiEligibilityReasonCode =
  | 'AI_INACTIVE'
  | 'ALREADY_LEADING'
  | 'ALREADY_PASSED'
  | 'SQUAD_FULL'
  | 'OVERSEAS_LIMIT'
  | 'INSUFFICIENT_PURSE'
  | 'RESERVE_BUDGET_PROTECTED'
  | 'BELOW_INTEREST_THRESHOLD'
  | 'EXCEEDS_MAX_WILLINGNESS';

export interface AiEligibilityResult {
  eligible: boolean;
  reasonCode?: AiEligibilityReasonCode;
  reason?: string;
}

export interface AiBidDecision {
  action: 'BID' | 'PASS';
  franchiseId: string;
  aiIdentifier: string;
  nextValidBidCrores: number;
  nextValidBidInr: number;
  evaluation: AiPlayerEvaluation;
  eligibility: AiEligibilityResult;
  /** Phase 3 rich intelligence outputs */
  cricketEvaluation: PlayerEvaluationResult;
  squadAnalysis: SquadCompositionAnalysis;
  scarcity: PlayerScarcityAnalysis;
  budgetPlan: BudgetPlanResult;
  valuation: FranchisePlayerValuation;
  personality: FranchisePersonalityProfile;
  explanation: DecisionExplanation;
}
