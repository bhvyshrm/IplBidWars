import type { PlayerCategoryRole } from '@/db/schema';
import type { PlayerRole } from '@/lib/types';

/**
 * Authoritative IPL Bid Wars auction pricing, set catalog, and bid increment rules.
 * Shared across backend validation, auction engine, and frontend UI.
 */

export const OFFICIAL_BASE_PRICES_CRORES = [2.0, 1.0, 0.5] as const;
export type OfficialBasePriceCrores = (typeof OFFICIAL_BASE_PRICES_CRORES)[number];

export const INITIAL_PURSE_CRORES = 100;
export const INR_PER_CRORE = 10_000_000;
export const INR_PER_LAKH = 100_000;
export const INITIAL_PURSE_INR = INITIAL_PURSE_CRORES * INR_PER_CRORE; // 1,000,000,000 (₹100 Crore)

export const DEFAULT_MIN_SQUAD_SIZE = 15;
export const DEFAULT_MAX_SQUAD_SIZE = 25;
export const MAX_OVERSEAS_PLAYERS = 8;
export const DEFAULT_TIMER_SECONDS = 10;
export const SOLD_SPOTLIGHT_DURATION_MS = 5000;
export const UNSOLD_TRANSITION_DURATION_MS = 2500;
export const DEFAULT_BID_INCREMENT = '0.10';

export const CURRENT_AUCTION_RULES_VERSION = 'ipl-rules-v1';

/**
 * Resolves the authoritative rules version for a room.
 * If the application's base rules version has advanced beyond the stored room prefix,
 * participants must acknowledge the updated rules version.
 */
export function getEffectiveRoomRulesVersion(roomRulesVersion: string): string {
  if (roomRulesVersion.startsWith(CURRENT_AUCTION_RULES_VERSION)) {
    return roomRulesVersion;
  }
  return CURRENT_AUCTION_RULES_VERSION;
}

/**
 * Validates that a participant's stored acknowledgement matches the room's current
 * active rules version AND the application's current rules version.
 */
export function isRulesVersionCurrent(
  acknowledgedRulesVersion: string | null | undefined,
  roomRulesVersion: string
): boolean {
  if (!acknowledgedRulesVersion) return false;
  const effectiveRoomVersion = getEffectiveRoomRulesVersion(roomRulesVersion);
  return (
    acknowledgedRulesVersion === effectiveRoomVersion &&
    acknowledgedRulesVersion.startsWith(CURRENT_AUCTION_RULES_VERSION)
  );
}

export interface PreAuctionRuleItem {
  number: number;
  title: string;
  summary: string;
  details: string[];
}

export const PRE_AUCTION_RULES: readonly PreAuctionRuleItem[] = [
  {
    number: 1,
    title: 'Starting Purse',
    summary: 'Every franchise begins with ₹100 Crore.',
    details: [
      'Each of the 10 franchises starts with an identical virtual purse of ₹100 Crore (₹100.00 Cr).',
      'Teams must manage their budget carefully throughout the auction. Negative purses are never permitted.',
    ],
  },
  {
    number: 2,
    title: 'Player Base Prices',
    summary: 'Official base prices: ₹50 Lakh, ₹1 Crore, and ₹2 Crore.',
    details: [
      'Every player in the pool starts at one of three predefined tiers: ₹50 Lakh, ₹1 Crore, or ₹2 Crore.',
      'Base prices are locked from the player database and cannot change during an active auction.',
    ],
  },
  {
    number: 3,
    title: 'Bid Increments',
    summary: '+₹10 Lakh below ₹1 Crore • +₹25 Lakh at or above ₹1 Crore.',
    details: [
      'When the current bid is below ₹1 Crore, the next bid increases by ₹10 Lakh (e.g., ₹50 L → ₹60 L, ₹90 L → ₹1 Cr).',
      'When the current bid is ₹1 Crore or above, the next bid increases by ₹25 Lakh (e.g., ₹1 Cr → ₹1.25 Cr, ₹1.75 Cr → ₹2 Cr, ₹2 Cr → ₹2.25 Cr).',
    ],
  },
  {
    number: 4,
    title: 'Bidding',
    summary: 'Server-validated bids synchronized for all participants.',
    details: [
      'Participants can bid only using their selected franchise and must exceed the current valid bid.',
      'A team cannot bid beyond its available remaining purse. The auction timer is synchronized across all participants and the server determines the winning bid.',
    ],
  },
  {
    number: 5,
    title: 'Player Sold',
    summary: 'Highest valid bidder wins when the gavel countdown expires.',
    details: [
      'When the timer reaches zero (or all rival franchises pass), the highest valid bidder wins the player.',
      'The final sold price is deducted from the winning franchise’s purse only, and the player joins their squad.',
    ],
  },
  {
    number: 6,
    title: 'Unsold Players',
    summary: 'Zero-bid players become Unsold with no purse deduction.',
    details: [
      'If nobody places a valid bid, the player is marked Unsold and no money is deducted from any team.',
      'Eligible capped main-pool unsold players are recorded in the separate Dynamic Unsold Players list (Set O).',
    ],
  },
  {
    number: 7,
    title: 'Auction Sets',
    summary: 'Official progression A → B → C → D → E → F → G → H → I → J → K → L → M → N → P.',
    details: [
      'Main auction sets progress strictly from A through P (skipping Set O), with players auctioned in sequential ascending player-number order.',
      'Set O remains a separate dynamic unsold-player stage outside the main sequence.',
    ],
  },
  {
    number: 8,
    title: 'Fair Play',
    summary: 'Authoritative server rules — no client overrides or duplicate bids.',
    details: [
      'No participant can bid on behalf of another franchise, manipulate the timer, or modify purses client-side.',
      'Duplicate bids and duplicate player allocations are blocked atomically by database transactions.',
    ],
  },
  {
    number: 9,
    title: 'Host Controls',
    summary: 'The room host controls auction start, pause/resume, and set transitions.',
    details: [
      'Only the room host may start the auction once all readiness and rules acknowledgement checks pass.',
      'The host also manages progression between completed sets and advancing to the next player lot.',
    ],
  },
  {
    number: 10,
    title: 'Final Squads',
    summary: 'Complete post-auction squad breakdown and team comparison.',
    details: [
      'At the conclusion of the auction, participants can review their complete squad, players purchased, total spending, and remaining purse.',
      'Compare squad balance and purse utilization across every participating franchise.',
    ],
  },
] as const;

export const OFFICIAL_BASE_PRICE_INR: Record<number, number> = {
  2.0: 20_000_000,
  1.0: 10_000_000,
  0.5: 5_000_000,
};

export type PriceTier = 'Premium' | 'Established' | 'Emerging';

export interface AuctionSetMeta {
  code: string;
  name: string;
  category: string;
  playerTier: 'Indian' | 'Overseas' | 'Indian A' | 'Dynamic' | 'Elite Marquee';
  primaryRole: string;
  requiredCount: number;
  order: number;
}

export const OFFICIAL_AUCTION_SETS: readonly AuctionSetMeta[] = [
  { code: 'A', name: 'Set A — Indian Batters', category: 'Indian Batters', playerTier: 'Indian', primaryRole: 'Batter', requiredCount: 35, order: 1 },
  { code: 'B', name: 'Set B — Overseas Batters', category: 'Overseas Batters', playerTier: 'Overseas', primaryRole: 'Batter', requiredCount: 25, order: 2 },
  { code: 'C', name: 'Set C — Indian Bowlers', category: 'Indian Bowlers', playerTier: 'Indian', primaryRole: 'Bowler', requiredCount: 25, order: 3 },
  { code: 'D', name: 'Set D — Overseas Bowlers', category: 'Overseas Bowlers', playerTier: 'Overseas', primaryRole: 'Bowler', requiredCount: 25, order: 4 },
  { code: 'E', name: 'Set E — Indian All-rounders', category: 'Indian All-rounders', playerTier: 'Indian', primaryRole: 'All-rounder', requiredCount: 35, order: 5 },
  { code: 'F', name: 'Set F — Overseas All-rounders', category: 'Overseas All-rounders', playerTier: 'Overseas', primaryRole: 'All-rounder', requiredCount: 25, order: 6 },
  { code: 'G', name: 'Set G — Indian Wicketkeepers', category: 'Indian Wicketkeepers', playerTier: 'Indian', primaryRole: 'Wicketkeeper', requiredCount: 10, order: 7 },
  { code: 'H', name: 'Set H — Overseas Wicketkeepers', category: 'Overseas Wicketkeepers', playerTier: 'Overseas', primaryRole: 'Wicketkeeper', requiredCount: 10, order: 8 },
  { code: 'I', name: 'Set I — Indian Spinners', category: 'Indian Spinners', playerTier: 'Indian', primaryRole: 'Spinner', requiredCount: 30, order: 9 },
  { code: 'J', name: 'Set J — Overseas Spinners', category: 'Overseas Spinners', playerTier: 'Overseas', primaryRole: 'Spinner', requiredCount: 20, order: 10 },
  { code: 'K', name: 'Set K — Indian A Batters', category: 'Indian A Batters', playerTier: 'Indian A', primaryRole: 'Batter', requiredCount: 20, order: 11 },
  { code: 'L', name: 'Set L — Indian A Bowlers', category: 'Indian A Bowlers', playerTier: 'Indian A', primaryRole: 'Bowler', requiredCount: 10, order: 12 },
  { code: 'M', name: 'Set M — Indian A Spinners', category: 'Indian A Spinners', playerTier: 'Indian A', primaryRole: 'Spinner', requiredCount: 10, order: 13 },
  { code: 'N', name: 'Set N — Indian A All-rounders', category: 'Indian A All-rounders', playerTier: 'Indian A', primaryRole: 'All-rounder', requiredCount: 10, order: 14 },
  { code: 'P', name: 'Set P — Indian A Wicketkeepers', category: 'Indian A Wicketkeepers', playerTier: 'Indian A', primaryRole: 'Wicketkeeper', requiredCount: 10, order: 15 },
  { code: 'O', name: 'Set O — Unsold Players', category: 'Unsold Players', playerTier: 'Dynamic', primaryRole: 'Dynamic', requiredCount: 0, order: 99 },
] as const;

export const MAIN_SET_CODES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'P'] as const;
export type MainSetCode = (typeof MAIN_SET_CODES)[number];

export const MARQUEE_SET_CODE = 'MQ' as const;
export const MARQUEE_SET_META: AuctionSetMeta = {
  code: MARQUEE_SET_CODE,
  name: 'Set MQ — Marquee Players',
  category: 'Marquee Players',
  playerTier: 'Elite Marquee',
  primaryRole: 'All Roles',
  requiredCount: 0,
  order: 0,
};

export function isMarqueeSetCode(setCode: string): boolean {
  return setCode.trim().toUpperCase() === MARQUEE_SET_CODE;
}

export function isMainSetCode(setCode: string): setCode is MainSetCode {
  return (MAIN_SET_CODES as readonly string[]).includes(setCode.toUpperCase());
}

export function isAuctionRoundSetCode(setCode: string): boolean {
  return isMarqueeSetCode(setCode) || isMainSetCode(setCode);
}

export interface SetNavigationLinks {
  currentSetCode: string;
  previousSetCode: string | null;
  nextSetCode: string | null;
  index: number;
  total: number;
}

export function getAdjacentSetCodes(setCode: string): SetNavigationLinks {
  const normalized = setCode.trim().toUpperCase();
  if (normalized === MARQUEE_SET_CODE) {
    return {
      currentSetCode: MARQUEE_SET_CODE,
      previousSetCode: null,
      nextSetCode: MAIN_SET_CODES[0],
      index: -1,
      total: MAIN_SET_CODES.length,
    };
  }
  const idx = (MAIN_SET_CODES as readonly string[]).indexOf(normalized);
  if (idx === -1) {
    return {
      currentSetCode: normalized,
      previousSetCode: null,
      nextSetCode: null,
      index: -1,
      total: MAIN_SET_CODES.length,
    };
  }
  return {
    currentSetCode: normalized,
    previousSetCode: idx > 0 ? MAIN_SET_CODES[idx - 1] : null,
    nextSetCode: idx < MAIN_SET_CODES.length - 1 ? MAIN_SET_CODES[idx + 1] : null,
    index: idx,
    total: MAIN_SET_CODES.length,
  };
}

export function getSetMeta(setCode: string): AuctionSetMeta | undefined {
  const normalized = setCode.trim().toUpperCase();
  if (normalized === MARQUEE_SET_CODE) {
    return MARQUEE_SET_META;
  }
  return OFFICIAL_AUCTION_SETS.find((s) => s.code === normalized);
}

/**
 * Convert Crores to integer Lakhs to avoid IEEE-754 floating-point drift.
 */
export function croresToLakhs(amountCrores: number): number {
  return Math.round(amountCrores * 100);
}

export function lakhsToCrores(lakhs: number): number {
  return Number((lakhs / 100).toFixed(2));
}

/**
 * Convert Crores to exact integer Indian Rupees (INR).
 * Steps through integer Lakhs so 0.10 Cr = ₹10,00,000 and 100 Cr = ₹1,00,00,00,000.
 */
export function croresToInr(amountCrores: number): number {
  return croresToLakhs(amountCrores) * INR_PER_LAKH;
}

export function inrToLakhs(amountInr: number): number {
  return Math.round(amountInr / INR_PER_LAKH);
}

export function inrToCrores(amountInr: number): number {
  return lakhsToCrores(inrToLakhs(amountInr));
}

/**
 * Mandatory two-tier IPL Bid Wars increment rule:
 * - Current bid < ₹1 Crore (< 100 Lakhs): +₹10 Lakh (+0.10 Cr)
 * - Current bid >= ₹1 Crore (>= 100 Lakhs): +₹25 Lakh (+0.25 Cr)
 */
export function getNextBidIncrement(currentBidCrores: number): number {
  const currentLakhs = croresToLakhs(currentBidCrores);
  return currentLakhs < 100 ? 0.1 : 0.25;
}

/**
 * Computes the exact next valid bid in Crores.
 * When currentBidCrores is null (opening bid), returns basePriceCrores.
 */
export function calculateNextValidBid(
  currentBidCrores: number | null,
  basePriceCrores: number
): number {
  if (currentBidCrores === null) {
    return lakhsToCrores(croresToLakhs(basePriceCrores));
  }
  const currentLakhs = croresToLakhs(currentBidCrores);
  const incrementLakhs = currentLakhs < 100 ? 10 : 25;
  return lakhsToCrores(currentLakhs + incrementLakhs);
}

/**
 * Maps an official base price in Crores to INR rupees and price tier.
 */
export function getBasePriceInr(basePriceCrores: number): number {
  const lakhs = croresToLakhs(basePriceCrores);
  if (lakhs === 200) return 20_000_000;
  if (lakhs === 100) return 10_000_000;
  if (lakhs === 50) return 5_000_000;
  return lakhs * 100_000;
}

export function getPriceTierFromBasePrice(basePriceCrores: number): PriceTier {
  const lakhs = croresToLakhs(basePriceCrores);
  if (lakhs >= 200) return 'Premium';
  if (lakhs >= 100) return 'Established';
  return 'Emerging';
}

export function formatBasePriceLabel(basePriceCrores: number): string {
  const lakhs = croresToLakhs(basePriceCrores);
  if (lakhs === 200) return '₹2 Crore';
  if (lakhs === 100) return '₹1 Crore';
  if (lakhs === 50) return '₹50 Lakh';
  if (lakhs >= 100) return `₹${(lakhs / 100).toFixed(2)} Cr`;
  return `₹${lakhs} L`;
}

/**
 * Compact INR display for auction logs, timelines, and live bid messages
 * (e.g. "₹50 L", "₹1.25 Cr").
 */
export function formatCroresShort(amountCrores: number): string {
  const lakhs = croresToLakhs(amountCrores);
  if (lakhs < 100 && lakhs > 0) return `₹${lakhs} L`;
  return `₹${(lakhs / 100).toFixed(2)} Cr`;
}

function defaultRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    const maxUint = 0xffffffff;
    const limit = maxUint - (maxUint % maxExclusive);
    const buf = new Uint32Array(1);
    let val = 0;
    do {
      globalThis.crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % maxExclusive;
  }
  return Math.floor(Math.random() * maxExclusive);
}

/**
 * Unbiased Fisher-Yates shuffle returning a new array without mutating the input.
 * Server callers pass Node's `crypto.randomInt(0, maxExclusive)`.
 */
export function fisherYatesShuffle<T>(
  items: readonly T[],
  randomIntFn: (maxExclusive: number) => number = defaultRandomInt
): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomIntFn(i + 1);
    const tmp = result[i];
    result[i] = result[j];
    result[j] = tmp;
  }
  return result;
}

/**
 * Finds the next main set code in the official A..P sequence (skipping Set O)
 * starting after `currentSetCode` and wrapping around if earlier sets remain.
 */
export function findNextMainSetCode(
  currentSetCode: string | null | undefined,
  availableSetCodes: ReadonlySet<string>
): MainSetCode | null {
  if (availableSetCodes.size === 0) return null;
  const normalized = currentSetCode?.trim().toUpperCase() ?? '';
  const startIdx = (MAIN_SET_CODES as readonly string[]).indexOf(normalized);

  for (let offset = 1; offset <= MAIN_SET_CODES.length; offset++) {
    const idx =
      startIdx >= 0
        ? (startIdx + offset) % MAIN_SET_CODES.length
        : offset - 1;
    const candidate = MAIN_SET_CODES[idx];
    if (availableSetCodes.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Normalizes a database or catalog player role to the display PlayerRole union.
 */
export function mapDbRoleToUiRole(
  role: PlayerCategoryRole | PlayerRole
): PlayerRole {
  return role === 'All-rounder' ? 'All-Rounder' : (role as PlayerRole);
}

export interface ParsedPlayerCodeOrder {
  setOrder: number;
  playerNumber: number;
  setCode: string;
}

/**
 * Extracts canonical set order and numeric player number from a playerCode (e.g., IPL-A-001 -> set A order 1, number 1).
 */
export function parsePlayerCodeOrder(
  playerCode: string | null | undefined,
  fallbackSetCode?: string | null
): ParsedPlayerCodeOrder {
  const code = (playerCode ?? '').trim().toUpperCase();
  const structuredMatch = code.match(/^IPL-([A-Z]+)-(\d+)$/);
  if (structuredMatch) {
    const setCode = structuredMatch[1];
    const playerNumber = Number.parseInt(structuredMatch[2], 10);
    return {
      setCode,
      setOrder: getSetMeta(setCode)?.order ?? 50,
      playerNumber: Number.isFinite(playerNumber)
        ? playerNumber
        : Number.MAX_SAFE_INTEGER,
    };
  }

  const normalizedFallbackSet = (fallbackSetCode ?? '').trim().toUpperCase();
  const trailingDigitsMatch = code.match(/(\d+)$/);
  const playerNumber = trailingDigitsMatch
    ? Number.parseInt(trailingDigitsMatch[1], 10)
    : Number.MAX_SAFE_INTEGER;

  return {
    setCode: normalizedFallbackSet,
    setOrder: normalizedFallbackSet
      ? (getSetMeta(normalizedFallbackSet)?.order ?? 50)
      : 50,
    playerNumber: Number.isFinite(playerNumber)
      ? playerNumber
      : Number.MAX_SAFE_INTEGER,
  };
}

export interface SequentialComparablePlayer {
  playerCode?: string | null;
  setCode?: string | null;
  normalizedName?: string | null;
  fullName?: string | null;
  name?: string | null;
  id?: string | null;
}

/**
 * Strictly deterministic ascending player-number comparator.
 * Orders by official set progression (A..P), then numeric player number (001, 002, 003...),
 * never by base price, alphabetical name first, or random shuffle.
 */
export function compareSequentialPlayerOrder(
  a: SequentialComparablePlayer,
  b: SequentialComparablePlayer
): number {
  const parsedA = parsePlayerCodeOrder(a.playerCode, a.setCode);
  const parsedB = parsePlayerCodeOrder(b.playerCode, b.setCode);

  if (parsedA.setOrder !== parsedB.setOrder) {
    return parsedA.setOrder - parsedB.setOrder;
  }
  if (parsedA.playerNumber !== parsedB.playerNumber) {
    return parsedA.playerNumber - parsedB.playerNumber;
  }

  const codeA = (a.playerCode ?? '').trim();
  const codeB = (b.playerCode ?? '').trim();
  if (codeA && codeB) {
    const diff = codeA.localeCompare(codeB, undefined, { numeric: true });
    if (diff !== 0) return diff;
  } else if (codeA || codeB) {
    return codeA ? -1 : 1;
  }

  const nameA = (a.normalizedName ?? a.fullName ?? a.name ?? '').trim();
  const nameB = (b.normalizedName ?? b.fullName ?? b.name ?? '').trim();
  const nameDiff = nameA.localeCompare(nameB);
  if (nameDiff !== 0) return nameDiff;

  return (a.id ?? '').localeCompare(b.id ?? '');
}

/**
 * Shared UI accent color for each IPL player role.
 */
export function getAccentColorForRole(role: string): string {
  switch (role) {
    case 'Wicketkeeper':
      return '#35C5E8';
    case 'Batter':
      return '#B8F34A';
    case 'All-rounder':
    case 'All-Rounder':
      return '#FFC94A';
    case 'Spinner':
      return '#A855F7';
    default:
      return '#FF8138';
  }
}
