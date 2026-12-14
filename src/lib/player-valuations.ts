import type { PlayerAuctionTier, PlayerCategoryRole } from '@/db/schema';

export interface PlayerValuationMetadata {
  auctionTier: PlayerAuctionTier;
  playerRating: number;
  reputationScore: number;
  battingImpact: number;
  bowlingImpact: number;
  allRoundValue: number;
  consistencyScore: number;
  roleScarcity: number;
  expectedAuctionValue: number; // Crores
  minimumCompetitiveValue: number; // Crores
  maximumCompetitiveValue: number; // Crores
}

interface MarqueeOverrideSpec {
  playerRating: number;
  reputationScore: number;
  battingImpact: number;
  bowlingImpact: number;
  allRoundValue: number;
  consistencyScore: number;
  roleScarcity: number;
  minimumCompetitiveValue: number;
  expectedAuctionValue: number;
  maximumCompetitiveValue: number;
}

/**
 * Calibrated valuation targets for verified catalog Marquee Players.
 * Keyed by lowercased trimmed canonical player name.
 * Note: Only players actually present in the 300-player DB catalog are classified
 * from this table; absent players are never added or duplicated.
 */
const MARQUEE_PLAYER_SPECS: Record<string, MarqueeOverrideSpec> = {
  'jasprit bumrah': {
    playerRating: 99,
    reputationScore: 99,
    battingImpact: 24,
    bowlingImpact: 99,
    allRoundValue: 40,
    consistencyScore: 98,
    roleScarcity: 99,
    minimumCompetitiveValue: 20.0,
    expectedAuctionValue: 22.25,
    maximumCompetitiveValue: 24.5,
  },
  'virat kohli': {
    playerRating: 98,
    reputationScore: 99,
    battingImpact: 98,
    bowlingImpact: 18,
    allRoundValue: 35,
    consistencyScore: 97,
    roleScarcity: 92,
    minimumCompetitiveValue: 18.0,
    expectedAuctionValue: 20.0,
    maximumCompetitiveValue: 22.5,
  },
  'rishabh pant': {
    playerRating: 96,
    reputationScore: 96,
    battingImpact: 95,
    bowlingImpact: 10,
    allRoundValue: 30,
    consistencyScore: 90,
    roleScarcity: 96,
    minimumCompetitiveValue: 16.0,
    expectedAuctionValue: 18.75,
    maximumCompetitiveValue: 22.0,
  },
  'hardik pandya': {
    playerRating: 96,
    reputationScore: 96,
    battingImpact: 89,
    bowlingImpact: 86,
    allRoundValue: 96,
    consistencyScore: 89,
    roleScarcity: 97,
    minimumCompetitiveValue: 15.0,
    expectedAuctionValue: 17.5,
    maximumCompetitiveValue: 20.5,
  },
  'rashid khan': {
    playerRating: 95,
    reputationScore: 95,
    battingImpact: 58,
    bowlingImpact: 96,
    allRoundValue: 74,
    consistencyScore: 94,
    roleScarcity: 95,
    minimumCompetitiveValue: 14.0,
    expectedAuctionValue: 16.75,
    maximumCompetitiveValue: 19.5,
  },
  'suryakumar yadav': {
    playerRating: 95,
    reputationScore: 94,
    battingImpact: 96,
    bowlingImpact: 12,
    allRoundValue: 25,
    consistencyScore: 91,
    roleScarcity: 92,
    minimumCompetitiveValue: 14.0,
    expectedAuctionValue: 16.25,
    maximumCompetitiveValue: 18.5,
  },
  'shubman gill': {
    playerRating: 94,
    reputationScore: 94,
    battingImpact: 94,
    bowlingImpact: 14,
    allRoundValue: 28,
    consistencyScore: 93,
    roleScarcity: 90,
    minimumCompetitiveValue: 14.0,
    expectedAuctionValue: 16.25,
    maximumCompetitiveValue: 18.5,
  },
  'rohit sharma': {
    playerRating: 93,
    reputationScore: 97,
    battingImpact: 93,
    bowlingImpact: 16,
    allRoundValue: 30,
    consistencyScore: 88,
    roleScarcity: 88,
    minimumCompetitiveValue: 14.0,
    expectedAuctionValue: 16.0,
    maximumCompetitiveValue: 18.5,
  },
  'yashasvi jaiswal': {
    playerRating: 93,
    reputationScore: 91,
    battingImpact: 94,
    bowlingImpact: 15,
    allRoundValue: 26,
    consistencyScore: 89,
    roleScarcity: 90,
    minimumCompetitiveValue: 13.0,
    expectedAuctionValue: 15.5,
    maximumCompetitiveValue: 18.0,
  },
  'ravindra jadeja': {
    playerRating: 93,
    reputationScore: 94,
    battingImpact: 82,
    bowlingImpact: 88,
    allRoundValue: 94,
    consistencyScore: 92,
    roleScarcity: 94,
    minimumCompetitiveValue: 13.0,
    expectedAuctionValue: 15.5,
    maximumCompetitiveValue: 18.0,
  },
  'arshdeep singh': {
    playerRating: 92,
    reputationScore: 90,
    battingImpact: 18,
    bowlingImpact: 93,
    allRoundValue: 32,
    consistencyScore: 89,
    roleScarcity: 95,
    minimumCompetitiveValue: 13.0,
    expectedAuctionValue: 15.5,
    maximumCompetitiveValue: 18.0,
  },
  'shreyas iyer': {
    playerRating: 92,
    reputationScore: 92,
    battingImpact: 91,
    bowlingImpact: 12,
    allRoundValue: 26,
    consistencyScore: 90,
    roleScarcity: 89,
    minimumCompetitiveValue: 13.0,
    expectedAuctionValue: 15.25,
    maximumCompetitiveValue: 18.0,
  },
  'jos buttler': {
    playerRating: 93,
    reputationScore: 93,
    battingImpact: 94,
    bowlingImpact: 10,
    allRoundValue: 25,
    consistencyScore: 90,
    roleScarcity: 91,
    minimumCompetitiveValue: 13.0,
    expectedAuctionValue: 15.5,
    maximumCompetitiveValue: 18.0,
  },
  'heinrich klaasen': {
    playerRating: 93,
    reputationScore: 91,
    battingImpact: 95,
    bowlingImpact: 10,
    allRoundValue: 25,
    consistencyScore: 90,
    roleScarcity: 92,
    minimumCompetitiveValue: 13.0,
    expectedAuctionValue: 15.5,
    maximumCompetitiveValue: 18.0,
  },
  'kl rahul': {
    playerRating: 91,
    reputationScore: 92,
    battingImpact: 90,
    bowlingImpact: 10,
    allRoundValue: 26,
    consistencyScore: 91,
    roleScarcity: 91,
    minimumCompetitiveValue: 12.0,
    expectedAuctionValue: 14.5,
    maximumCompetitiveValue: 17.0,
  },
  'pat cummins': {
    playerRating: 92,
    reputationScore: 94,
    battingImpact: 52,
    bowlingImpact: 91,
    allRoundValue: 68,
    consistencyScore: 90,
    roleScarcity: 90,
    minimumCompetitiveValue: 12.0,
    expectedAuctionValue: 14.75,
    maximumCompetitiveValue: 17.5,
  },
  'mitchell starc': {
    playerRating: 91,
    reputationScore: 93,
    battingImpact: 36,
    bowlingImpact: 92,
    allRoundValue: 50,
    consistencyScore: 86,
    roleScarcity: 90,
    minimumCompetitiveValue: 12.0,
    expectedAuctionValue: 14.5,
    maximumCompetitiveValue: 17.0,
  },
  'kuldeep yadav': {
    playerRating: 90,
    reputationScore: 88,
    battingImpact: 24,
    bowlingImpact: 92,
    allRoundValue: 36,
    consistencyScore: 89,
    roleScarcity: 92,
    minimumCompetitiveValue: 10.0,
    expectedAuctionValue: 12.5,
    maximumCompetitiveValue: 15.0,
  },
  'yuzvendra chahal': {
    playerRating: 89,
    reputationScore: 90,
    battingImpact: 14,
    bowlingImpact: 91,
    allRoundValue: 25,
    consistencyScore: 88,
    roleScarcity: 90,
    minimumCompetitiveValue: 10.0,
    expectedAuctionValue: 12.25,
    maximumCompetitiveValue: 15.0,
  },
  'travis head': {
    playerRating: 92,
    reputationScore: 90,
    battingImpact: 94,
    bowlingImpact: 32,
    allRoundValue: 52,
    consistencyScore: 87,
    roleScarcity: 88,
    minimumCompetitiveValue: 11.5,
    expectedAuctionValue: 14.25,
    maximumCompetitiveValue: 17.0,
  },
  'nicholas pooran': {
    playerRating: 92,
    reputationScore: 90,
    battingImpact: 93,
    bowlingImpact: 10,
    allRoundValue: 25,
    consistencyScore: 88,
    roleScarcity: 90,
    minimumCompetitiveValue: 11.5,
    expectedAuctionValue: 14.0,
    maximumCompetitiveValue: 16.75,
  },
  'sunil narine': {
    playerRating: 91,
    reputationScore: 93,
    battingImpact: 82,
    bowlingImpact: 92,
    allRoundValue: 92,
    consistencyScore: 89,
    roleScarcity: 91,
    minimumCompetitiveValue: 11.0,
    expectedAuctionValue: 13.5,
    maximumCompetitiveValue: 16.5,
  },
  'sanju samson': {
    playerRating: 91,
    reputationScore: 90,
    battingImpact: 91,
    bowlingImpact: 10,
    allRoundValue: 26,
    consistencyScore: 87,
    roleScarcity: 92,
    minimumCompetitiveValue: 11.5,
    expectedAuctionValue: 14.0,
    maximumCompetitiveValue: 16.75,
  },
  'ruturaj gaikwad': {
    playerRating: 90,
    reputationScore: 89,
    battingImpact: 90,
    bowlingImpact: 12,
    allRoundValue: 25,
    consistencyScore: 92,
    roleScarcity: 86,
    minimumCompetitiveValue: 10.5,
    expectedAuctionValue: 13.0,
    maximumCompetitiveValue: 16.0,
  },
  'axar patel': {
    playerRating: 90,
    reputationScore: 88,
    battingImpact: 78,
    bowlingImpact: 89,
    allRoundValue: 92,
    consistencyScore: 91,
    roleScarcity: 93,
    minimumCompetitiveValue: 10.5,
    expectedAuctionValue: 13.25,
    maximumCompetitiveValue: 16.0,
  },
  'varun chakaravarthy': {
    playerRating: 90,
    reputationScore: 87,
    battingImpact: 14,
    bowlingImpact: 92,
    allRoundValue: 28,
    consistencyScore: 89,
    roleScarcity: 92,
    minimumCompetitiveValue: 10.0,
    expectedAuctionValue: 12.75,
    maximumCompetitiveValue: 15.5,
  },
  'varun chakravarthy': {
    playerRating: 90,
    reputationScore: 87,
    battingImpact: 14,
    bowlingImpact: 92,
    allRoundValue: 28,
    consistencyScore: 89,
    roleScarcity: 92,
    minimumCompetitiveValue: 10.0,
    expectedAuctionValue: 12.75,
    maximumCompetitiveValue: 15.5,
  },
  'mohammed siraj': {
    playerRating: 89,
    reputationScore: 89,
    battingImpact: 16,
    bowlingImpact: 90,
    allRoundValue: 28,
    consistencyScore: 86,
    roleScarcity: 91,
    minimumCompetitiveValue: 10.0,
    expectedAuctionValue: 12.5,
    maximumCompetitiveValue: 15.5,
  },
  'mohammed shami': {
    playerRating: 89,
    reputationScore: 90,
    battingImpact: 18,
    bowlingImpact: 91,
    allRoundValue: 30,
    consistencyScore: 88,
    roleScarcity: 90,
    minimumCompetitiveValue: 9.5,
    expectedAuctionValue: 12.0,
    maximumCompetitiveValue: 15.0,
  },
  'josh hazlewood': {
    playerRating: 90,
    reputationScore: 89,
    battingImpact: 18,
    bowlingImpact: 92,
    allRoundValue: 30,
    consistencyScore: 92,
    roleScarcity: 89,
    minimumCompetitiveValue: 10.0,
    expectedAuctionValue: 12.5,
    maximumCompetitiveValue: 15.25,
  },
  'trent boult': {
    playerRating: 90,
    reputationScore: 91,
    battingImpact: 24,
    bowlingImpact: 91,
    allRoundValue: 34,
    consistencyScore: 90,
    roleScarcity: 90,
    minimumCompetitiveValue: 10.0,
    expectedAuctionValue: 12.5,
    maximumCompetitiveValue: 15.25,
  },
  'kagiso rabada': {
    playerRating: 89,
    reputationScore: 89,
    battingImpact: 28,
    bowlingImpact: 90,
    allRoundValue: 38,
    consistencyScore: 87,
    roleScarcity: 88,
    minimumCompetitiveValue: 9.5,
    expectedAuctionValue: 11.75,
    maximumCompetitiveValue: 14.5,
  },
  'jofra archer': {
    playerRating: 88,
    reputationScore: 89,
    battingImpact: 36,
    bowlingImpact: 90,
    allRoundValue: 44,
    consistencyScore: 80,
    roleScarcity: 88,
    minimumCompetitiveValue: 8.5,
    expectedAuctionValue: 11.0,
    maximumCompetitiveValue: 14.0,
  },
  'rinku singh': {
    playerRating: 88,
    reputationScore: 87,
    battingImpact: 90,
    bowlingImpact: 12,
    allRoundValue: 26,
    consistencyScore: 89,
    roleScarcity: 91,
    minimumCompetitiveValue: 9.0,
    expectedAuctionValue: 11.5,
    maximumCompetitiveValue: 14.25,
  },
  'tilak varma': {
    playerRating: 89,
    reputationScore: 86,
    battingImpact: 90,
    bowlingImpact: 28,
    allRoundValue: 46,
    consistencyScore: 89,
    roleScarcity: 89,
    minimumCompetitiveValue: 9.5,
    expectedAuctionValue: 12.0,
    maximumCompetitiveValue: 14.75,
  },
  'cameron green': {
    playerRating: 88,
    reputationScore: 87,
    battingImpact: 84,
    bowlingImpact: 78,
    allRoundValue: 90,
    consistencyScore: 85,
    roleScarcity: 90,
    minimumCompetitiveValue: 9.0,
    expectedAuctionValue: 11.5,
    maximumCompetitiveValue: 14.5,
  },
  'bhuvneshwar kumar': {
    playerRating: 86,
    reputationScore: 89,
    battingImpact: 28,
    bowlingImpact: 87,
    allRoundValue: 36,
    consistencyScore: 88,
    roleScarcity: 87,
    minimumCompetitiveValue: 7.0,
    expectedAuctionValue: 9.25,
    maximumCompetitiveValue: 12.0,
  },
  // Present here strictly for calibration if an admin explicitly adds them later.
  'glenn maxwell': {
    playerRating: 89,
    reputationScore: 91,
    battingImpact: 88,
    bowlingImpact: 72,
    allRoundValue: 88,
    consistencyScore: 76,
    roleScarcity: 88,
    minimumCompetitiveValue: 8.0,
    expectedAuctionValue: 11.0,
    maximumCompetitiveValue: 14.5,
  },
  'andre russell': {
    playerRating: 91,
    reputationScore: 93,
    battingImpact: 92,
    bowlingImpact: 82,
    allRoundValue: 93,
    consistencyScore: 83,
    roleScarcity: 92,
    minimumCompetitiveValue: 11.0,
    expectedAuctionValue: 13.75,
    maximumCompetitiveValue: 17.0,
  },
};

function normalizeLookupName(fullName: string): string {
  return fullName.trim().toLowerCase().replace(/\s+/g, ' ');
}

function stableHashInt(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

function parseCatalogOrderWithinSet(playerCode: string | null | undefined): number {
  if (!playerCode) return 15;
  const match = playerCode.match(/(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : 15;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roundToQuarterCrore(value: number): number {
  return Number((Math.round(value * 4) / 4).toFixed(2));
}

/**
 * Computes deterministic, cricket-authentic valuation metadata for any catalog player
 * without modifying their original basePrice, setCode, nationality, or primaryRole.
 */
export function resolvePlayerValuationMetadata(input: {
  playerCode?: string | null;
  fullName: string;
  setCode?: string | null;
  primaryRole: PlayerCategoryRole;
  basePriceCrores: number;
  isOverseas: boolean;
  isCapped: boolean;
}): PlayerValuationMetadata {
  const normalized = normalizeLookupName(input.fullName);
  const marqueeSpec = MARQUEE_PLAYER_SPECS[normalized];
  if (marqueeSpec) {
    return {
      auctionTier: 'MARQUEE',
      ...marqueeSpec,
    };
  }

  const base = Number(input.basePriceCrores);
  const rankInSet = parseCatalogOrderWithinSet(input.playerCode);
  const jitter = (stableHashInt(normalized) % 100) / 100; // 0..0.99

  let auctionTier: PlayerAuctionTier = 'REGULAR';
  if (base >= 1.95) {
    auctionTier = 'PREMIUM';
  } else if (base >= 0.95 || input.isCapped) {
    auctionTier = 'REGULAR';
  } else {
    auctionTier = 'EMERGING';
  }

  // Higher rank in set (lower number like 004..012) generally corresponds to stronger catalog placement
  const orderBonus = clamp((20 - rankInSet) * 0.45, -3, 6);
  const cappedBonus = input.isCapped ? 5 : 0;
  const baseQuality =
    auctionTier === 'PREMIUM'
      ? 79 + orderBonus + jitter * 5
      : auctionTier === 'REGULAR'
        ? 69 + cappedBonus * 0.6 + orderBonus * 0.8 + jitter * 5
        : 58 + orderBonus * 0.6 + jitter * 6;

  const playerRating = clamp(Math.round(baseQuality), 52, 88);
  const reputationScore = clamp(
    Math.round(
      playerRating + (base >= 2 ? 3 : base >= 1 ? 0 : -4) + (input.isCapped ? 2 : -5)
    ),
    48,
    88
  );
  const consistencyScore = clamp(
    Math.round(playerRating - 2 + (jitter - 0.5) * 8),
    48,
    89
  );

  // Role scarcity: Indian keepers, Indian pace, and quality all-rounders carry higher domestic premium
  const indianBonus = input.isOverseas ? 0 : 7;
  let roleBaseScarcity = 58;
  let battingImpact = 40;
  let bowlingImpact = 25;
  let allRoundValue = 25;

  switch (input.primaryRole) {
    case 'Batter':
      roleBaseScarcity = 60 + indianBonus;
      battingImpact = clamp(playerRating + 2, 50, 89);
      bowlingImpact = 15 + Math.round(jitter * 12);
      allRoundValue = 24 + Math.round(jitter * 14);
      break;
    case 'Bowler':
      roleBaseScarcity = 65 + indianBonus;
      battingImpact = 18 + Math.round(jitter * 16);
      bowlingImpact = clamp(playerRating + 3, 52, 90);
      allRoundValue = 26 + Math.round(jitter * 15);
      break;
    case 'Spinner':
      roleBaseScarcity = 63 + indianBonus;
      battingImpact = 20 + Math.round(jitter * 15);
      bowlingImpact = clamp(playerRating + 2, 50, 89);
      allRoundValue = 28 + Math.round(jitter * 16);
      break;
    case 'Wicketkeeper':
      roleBaseScarcity = 68 + indianBonus;
      battingImpact = clamp(playerRating + 1, 50, 88);
      bowlingImpact = 10;
      allRoundValue = 24 + Math.round(jitter * 10);
      break;
    case 'All-rounder':
      roleBaseScarcity = 70 + indianBonus;
      battingImpact = clamp(Math.round(playerRating * 0.9), 46, 86);
      bowlingImpact = clamp(Math.round(playerRating * 0.88), 45, 86);
      allRoundValue = clamp(playerRating + 4, 55, 90);
      break;
  }

  const roleScarcity = clamp(Math.round(roleBaseScarcity + (jitter - 0.5) * 6), 45, 92);

  // Calibrated competitive value ranges scaled tightly around ₹100 Cr auction economics
  let minVal: number;
  let expectedVal: number;
  let maxVal: number;

  if (auctionTier === 'PREMIUM') {
    const tierFactor = (playerRating - 75) / 13; // ~0.2..1.0
    const domesticBump = input.isOverseas ? 0 : 1.0;
    minVal = Math.max(base, roundToQuarterCrore(2.5 + tierFactor * 2.2 + domesticBump * 0.5));
    expectedVal = roundToQuarterCrore(3.75 + tierFactor * 3.5 + domesticBump * 0.85);
    maxVal = roundToQuarterCrore(5.5 + tierFactor * 4.5 + domesticBump * 1.25);
  } else if (auctionTier === 'REGULAR') {
    const tierFactor = clamp((playerRating - 62) / 18, 0, 1);
    const domesticBump = input.isOverseas ? 0 : 0.5;
    minVal = Math.max(base, roundToQuarterCrore(base + tierFactor * 0.8 + domesticBump * 0.25));
    expectedVal = Math.max(minVal, roundToQuarterCrore(base + 0.5 + tierFactor * 1.75 + domesticBump * 0.5));
    maxVal = Math.max(expectedVal + 0.5, roundToQuarterCrore(base + 1.5 + tierFactor * 2.8 + domesticBump * 0.85));
  } else {
    // EMERGING (₹50L uncapped/young depth picks; occasional breakout uncapped battle)
    const tierFactor = clamp((playerRating - 54) / 16, 0, 1);
    minVal = base;
    expectedVal = Math.max(base, roundToQuarterCrore(base + tierFactor * 0.75 + (jitter > 0.75 ? 0.35 : 0)));
    maxVal = Math.max(expectedVal + 0.5, roundToQuarterCrore(1.0 + tierFactor * 1.65 + (jitter > 0.8 ? 0.85 : 0)));
  }

  return {
    auctionTier,
    playerRating,
    reputationScore,
    battingImpact,
    bowlingImpact,
    allRoundValue,
    consistencyScore,
    roleScarcity,
    minimumCompetitiveValue: minVal,
    expectedAuctionValue: expectedVal,
    maximumCompetitiveValue: maxVal,
  };
}

export function isMarqueePlayerName(fullName: string): boolean {
  return Boolean(MARQUEE_PLAYER_SPECS[normalizeLookupName(fullName)]);
}
