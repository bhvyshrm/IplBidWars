import type { AiDifficulty } from '@/db/schema';
import { FRANCHISE_PERSONALITY_HINTS } from '@/lib/ai/franchise-hints';
import type {
  FranchisePersonalityProfile,
  PublicFranchisePersonalityInfo,
} from '@/lib/ai/ai-types';

export const FRANCHISE_PERSONALITY_VERSION = 'personality-v1';

const PERSONALITY_NUMERIC_KEYS = [
  'aggression',
  'riskTolerance',
  'experiencePreference',
  'youngPlayerPreference',
  'battingPriority',
  'bowlingPriority',
  'spinPriority',
  'pacePriority',
  'allRounderPriority',
  'wicketkeeperPriority',
  'versatilityPreference',
  'budgetConservatism',
  'scarcitySensitivity',
  'indianCorePreference',
  'impactPlayerPreference',
] as const;

export const DEFAULT_PERSONALITY_METRICS: Omit<
  FranchisePersonalityProfile,
  | 'personalityId'
  | 'franchiseId'
  | 'configVersion'
  | 'personalityName'
  | 'shortDescription'
  | 'strategicTendencies'
  | 'typicalPriorities'
  | 'responseStyle'
> = {
  aggression: 55,
  riskTolerance: 50,
  experiencePreference: 55,
  youngPlayerPreference: 50,
  battingPriority: 60,
  bowlingPriority: 60,
  spinPriority: 55,
  pacePriority: 60,
  allRounderPriority: 60,
  wicketkeeperPriority: 55,
  versatilityPreference: 60,
  budgetConservatism: 55,
  scarcitySensitivity: 60,
  indianCorePreference: 60,
  impactPlayerPreference: 55,
};

const RAW_FRANCHISE_PERSONALITIES: Record<string, FranchisePersonalityProfile> = {
  csk: {
    personalityId: 'csk-veteran-balance',
    franchiseId: 'csk',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Veteran Core & Spin Precision',
    shortDescription:
      'Fictional strategy profile emphasizing proven experience, steady reliability, and structured squad balance.',
    strategicTendencies: ['Experience first', 'Spin craft', 'Measured purse discipline'],
    typicalPriorities: ['Capped All-rounders', 'Control Spinners', 'Reliable Keepers'],
    responseStyle: 'deliberate',
    aggression: 48,
    riskTolerance: 36,
    experiencePreference: 92,
    youngPlayerPreference: 38,
    battingPriority: 65,
    bowlingPriority: 68,
    spinPriority: 84,
    pacePriority: 58,
    allRounderPriority: 80,
    wicketkeeperPriority: 74,
    versatilityPreference: 76,
    budgetConservatism: 72,
    scarcitySensitivity: 72,
    indianCorePreference: 74,
    impactPlayerPreference: 56,
  },
  dc: {
    personalityId: 'dc-indian-core-flex',
    franchiseId: 'dc',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Indian Core & Role Balance',
    shortDescription:
      'Fictional strategy profile prioritizing a flexible Indian core, clean role symmetry, and adaptable middle orders.',
    strategicTendencies: ['Indian core focus', 'Flexible slots', 'Value hunting'],
    typicalPriorities: ['Indian Batters', 'Keeper-Batters', 'Multi-phase Bowlers'],
    responseStyle: 'normal',
    aggression: 58,
    riskTolerance: 54,
    experiencePreference: 56,
    youngPlayerPreference: 72,
    battingPriority: 68,
    bowlingPriority: 64,
    spinPriority: 64,
    pacePriority: 65,
    allRounderPriority: 68,
    wicketkeeperPriority: 70,
    versatilityPreference: 74,
    budgetConservatism: 60,
    scarcitySensitivity: 66,
    indianCorePreference: 90,
    impactPlayerPreference: 62,
  },
  gt: {
    personalityId: 'gt-tactical-bowling',
    franchiseId: 'gt',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Tactical Bowling & Versatility',
    shortDescription:
      'Fictional strategy profile built around disciplined bowling attacks, adaptable all-rounders, and tactical patience.',
    strategicTendencies: ['Tactical patience', 'Dependable bowling', 'Two-way versatility'],
    typicalPriorities: ['Strike Bowlers', 'Spinners', 'Flexible All-rounders'],
    responseStyle: 'deliberate',
    aggression: 52,
    riskTolerance: 40,
    experiencePreference: 68,
    youngPlayerPreference: 58,
    battingPriority: 58,
    bowlingPriority: 86,
    spinPriority: 76,
    pacePriority: 82,
    allRounderPriority: 78,
    wicketkeeperPriority: 60,
    versatilityPreference: 84,
    budgetConservatism: 74,
    scarcitySensitivity: 78,
    indianCorePreference: 70,
    impactPlayerPreference: 64,
  },
  kkr: {
    personalityId: 'kkr-spin-allround-firepower',
    franchiseId: 'kkr',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Spin Control & Explosive All-Rounders',
    shortDescription:
      'Fictional strategy profile targeting mystery spin, power-hitting depth, and high-ceiling all-rounders.',
    strategicTendencies: ['Spin aggression', 'Power-hitting focus', 'All-rounder heavy'],
    typicalPriorities: ['Frontline Spinners', 'Batting All-rounders', 'Explosive Middle Order'],
    responseStyle: 'normal',
    aggression: 72,
    riskTolerance: 68,
    experiencePreference: 60,
    youngPlayerPreference: 62,
    battingPriority: 76,
    bowlingPriority: 70,
    spinPriority: 92,
    pacePriority: 56,
    allRounderPriority: 90,
    wicketkeeperPriority: 60,
    versatilityPreference: 82,
    budgetConservatism: 44,
    scarcitySensitivity: 72,
    indianCorePreference: 60,
    impactPlayerPreference: 82,
  },
  lsg: {
    personalityId: 'lsg-pace-batting-depth',
    franchiseId: 'lsg',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Balanced Squad & Pace Depth',
    shortDescription:
      'Fictional strategy profile emphasizing express pace options, deep batting lineups, and structured role cover.',
    strategicTendencies: ['Pace battery depth', 'Batting cushion', 'Balanced backups'],
    typicalPriorities: ['Fast Bowlers', 'Top-order Anchors', 'Utility All-rounders'],
    responseStyle: 'normal',
    aggression: 56,
    riskTolerance: 48,
    experiencePreference: 64,
    youngPlayerPreference: 58,
    battingPriority: 74,
    bowlingPriority: 72,
    spinPriority: 54,
    pacePriority: 84,
    allRounderPriority: 70,
    wicketkeeperPriority: 68,
    versatilityPreference: 68,
    budgetConservatism: 62,
    scarcitySensitivity: 64,
    indianCorePreference: 72,
    impactPlayerPreference: 64,
  },
  mi: {
    personalityId: 'mi-impact-pace-spine',
    franchiseId: 'mi',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Impact Stars & Express Pace',
    shortDescription:
      'Fictional strategy profile investing decisively in premier match-winners, fast bowling spearheads, and a strong core.',
    strategicTendencies: ['Marquee conviction', 'Pace spearheads', 'Strong Indian core'],
    typicalPriorities: ['Marquee Batters', 'Express Pacers', 'Clutch All-rounders'],
    responseStyle: 'quick',
    aggression: 78,
    riskTolerance: 62,
    experiencePreference: 74,
    youngPlayerPreference: 62,
    battingPriority: 76,
    bowlingPriority: 80,
    spinPriority: 54,
    pacePriority: 92,
    allRounderPriority: 78,
    wicketkeeperPriority: 66,
    versatilityPreference: 72,
    budgetConservatism: 38,
    scarcitySensitivity: 76,
    indianCorePreference: 78,
    impactPlayerPreference: 92,
  },
  pbks: {
    personalityId: 'pbks-aggressive-impact',
    franchiseId: 'pbks',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Aggressive Impact Hunter',
    shortDescription:
      'Fictional strategy profile known for fearless bidding wars on high-impact stars and flexible role combinations.',
    strategicTendencies: ['High-tempo bidding', 'Impact premiums', 'Roster flexibility'],
    typicalPriorities: ['Marquee Impact Players', 'Power Hitters', 'Pace All-rounders'],
    responseStyle: 'quick',
    aggression: 90,
    riskTolerance: 82,
    experiencePreference: 52,
    youngPlayerPreference: 66,
    battingPriority: 76,
    bowlingPriority: 68,
    spinPriority: 54,
    pacePriority: 76,
    allRounderPriority: 82,
    wicketkeeperPriority: 64,
    versatilityPreference: 80,
    budgetConservatism: 26,
    scarcitySensitivity: 58,
    indianCorePreference: 56,
    impactPlayerPreference: 94,
  },
  rr: {
    personalityId: 'rr-youth-spin-versatility',
    franchiseId: 'rr',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Emerging Talent & Spin Craft',
    shortDescription:
      'Fictional strategy profile targeting emerging uncapped talent, incisive spin options, and multi-skill versatility.',
    strategicTendencies: ['Emerging talent eye', 'Spin duo priority', 'High versatility'],
    typicalPriorities: ['Uncapped Gems', 'Attacking Spinners', 'Dual-role Keepers'],
    responseStyle: 'deliberate',
    aggression: 54,
    riskTolerance: 58,
    experiencePreference: 42,
    youngPlayerPreference: 92,
    battingPriority: 68,
    bowlingPriority: 74,
    spinPriority: 86,
    pacePriority: 64,
    allRounderPriority: 72,
    wicketkeeperPriority: 70,
    versatilityPreference: 88,
    budgetConservatism: 64,
    scarcitySensitivity: 74,
    indianCorePreference: 72,
    impactPlayerPreference: 64,
  },
  rcb: {
    personalityId: 'rcb-batting-bowling-balance',
    franchiseId: 'rcb',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Explosive Batting & Attack Balance',
    shortDescription:
      'Fictional strategy profile led by top-order batting firepower reinforced by balanced wicket-taking bowlers.',
    strategicTendencies: ['Batting firepower', 'Wicket-taking pace', 'Bold marquee bids'],
    typicalPriorities: ['Premier Batters', 'Death-over Bowlers', 'Keeper-Finishers'],
    responseStyle: 'quick',
    aggression: 76,
    riskTolerance: 70,
    experiencePreference: 62,
    youngPlayerPreference: 56,
    battingPriority: 92,
    bowlingPriority: 74,
    spinPriority: 58,
    pacePriority: 80,
    allRounderPriority: 66,
    wicketkeeperPriority: 72,
    versatilityPreference: 64,
    budgetConservatism: 40,
    scarcitySensitivity: 62,
    indianCorePreference: 64,
    impactPlayerPreference: 84,
  },
  srh: {
    personalityId: 'srh-power-batting-pace',
    franchiseId: 'srh',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Relentless Pace & Power Hitting',
    shortDescription:
      'Fictional strategy profile focused on ultra-aggressive boundary hitters and high-velocity pace attacks.',
    strategicTendencies: ['Six-hitting tempo', 'Pace firepower', 'Fast openings'],
    typicalPriorities: ['Power Batters', 'Strike Pacers', 'Pace All-rounders'],
    responseStyle: 'quick',
    aggression: 82,
    riskTolerance: 72,
    experiencePreference: 58,
    youngPlayerPreference: 64,
    battingPriority: 88,
    bowlingPriority: 76,
    spinPriority: 48,
    pacePriority: 90,
    allRounderPriority: 72,
    wicketkeeperPriority: 62,
    versatilityPreference: 66,
    budgetConservatism: 36,
    scarcitySensitivity: 64,
    indianCorePreference: 54,
    impactPlayerPreference: 86,
  },
};

function clamp0to100(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Validates and clamps a franchise personality profile so all weights remain normalized [0..100].
 */
export function validateFranchisePersonality(
  raw: FranchisePersonalityProfile
): FranchisePersonalityProfile {
  const normalized: FranchisePersonalityProfile = { ...raw };
  for (const key of PERSONALITY_NUMERIC_KEYS) {
    normalized[key] = clamp0to100(normalized[key]);
  }
  return normalized;
}

/**
 * Returns the validated personality configuration for a franchise ID,
 * with optional test/balancing overrides without modifying the core auction engine.
 */
export function getFranchisePersonality(
  franchiseId: string,
  overrides?: Partial<FranchisePersonalityProfile>
): FranchisePersonalityProfile {
  const key = franchiseId.trim().toLowerCase();
  const base: FranchisePersonalityProfile = RAW_FRANCHISE_PERSONALITIES[key] ?? {
    personalityId: `${key || 'generic'}-balanced`,
    franchiseId: key || 'generic',
    configVersion: FRANCHISE_PERSONALITY_VERSION,
    personalityName: 'Balanced Franchise',
    shortDescription: 'Fictional balanced auction strategy profile.',
    strategicTendencies: ['Balanced roster', 'Purse control'],
    typicalPriorities: ['Core Batters', 'Strike Bowlers'],
    responseStyle: 'normal',
    ...DEFAULT_PERSONALITY_METRICS,
  };

  const hint = FRANCHISE_PERSONALITY_HINTS[key];
  return validateFranchisePersonality({
    ...base,
    ...(hint
      ? {
          marqueeAppetite: hint.marqueeAppetite,
          rivalryAffinity: hint.rivalryAffinity,
          overseasBalancePreference: hint.overseasBalancePreference,
          purseConservationBias: hint.purseConservationBias,
          openingStyle: hint.openingStyle,
          preferredRoles: hint.preferredRoles,
          signatureCandidateNames: hint.signatureCandidateNames,
        }
      : {}),
    ...overrides,
    franchiseId: base.franchiseId,
  });
}

export function getPublicFranchisePersonality(
  franchiseId: string
): PublicFranchisePersonalityInfo {
  const p = getFranchisePersonality(franchiseId);
  return {
    personalityId: p.personalityId,
    franchiseId: p.franchiseId,
    personalityName: p.personalityName,
    shortDescription: p.shortDescription,
    strategicTendencies: p.strategicTendencies,
    typicalPriorities: p.typicalPriorities,
    responseStyle: p.responseStyle,
    isFictionalProfile: true,
  };
}

export function listPublicFranchisePersonalities(): PublicFranchisePersonalityInfo[] {
  return Object.keys(RAW_FRANCHISE_PERSONALITIES).map((id) =>
    getPublicFranchisePersonality(id)
  );
}

export const DIFFICULTY_MODE_DETAILS: Record<
  AiDifficulty,
  {
    id: AiDifficulty;
    label: string;
    shortDesc: string;
    bullets: string[];
    accent: string;
  }
> = {
  easy: {
    id: 'easy',
    label: 'Easy',
    shortDesc: 'Casual strategy — simpler evaluations, relaxed scarcity tracking, and softer purse planning.',
    bullets: [
      'Overlooks long-term squad balance gaps early',
      'Less sensitive to scarce roles or alternatives',
      'Still enforces full ₹100 Cr purse & squad limits',
    ],
    accent: '#B8F34A',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortDesc: 'Balanced competition — solid cricket evaluation, role awareness, and sensible reserve protection.',
    bullets: [
      'Balances cricket quality with current squad needs',
      'Tracks upcoming pool scarcity across sets',
      'Adjusts valuation as roles fill up',
    ],
    accent: '#FFC94A',
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    shortDesc: 'Disciplined rivals — sharp evaluations, multi-set planning, strict reserve discipline, and zero waste.',
    bullets: [
      'Plans ahead across remaining sets and critical roles',
      'Waits when depth alternatives exist; pays for true scarcity',
      'Fair rules — no hidden info or extra purse',
    ],
    accent: '#FF8138',
  },
};
