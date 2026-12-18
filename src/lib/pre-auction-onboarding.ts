import {
  DEFAULT_MAX_SQUAD_SIZE,
  DEFAULT_MIN_SQUAD_SIZE,
  DEFAULT_TIMER_SECONDS,
  INITIAL_PURSE_CRORES,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import type {
  AuctionFranchiseState,
  AuctionStateSnapshot,
} from '@/lib/realtime/auction-types';

export type OnboardingStep =
  | 'welcome'
  | 'rules'
  | 'controls'
  | 'opponents'
  | 'pool'
  | 'ready';

export interface OnboardingStepMeta {
  id: OnboardingStep;
  number: number;
  label: string;
  shortLabel: string;
}

export const ONBOARDING_STEPS: readonly OnboardingStepMeta[] = [
  { id: 'welcome', number: 1, label: 'Welcome', shortLabel: 'Welcome' },
  { id: 'rules', number: 2, label: 'How It Works', shortLabel: 'Rules' },
  { id: 'controls', number: 3, label: 'Controls', shortLabel: 'Controls' },
  { id: 'opponents', number: 4, label: 'Opponents', shortLabel: 'Rivals' },
  { id: 'pool', number: 5, label: 'Player Pool', shortLabel: 'Pool' },
  { id: 'ready', number: 6, label: 'Ready Check', shortLabel: 'Ready' },
] as const;

export type TutorialControlId =
  | 'bid'
  | 'pass'
  | 'purse'
  | 'squad'
  | 'player-card'
  | 'auction-timer'
  | 'current-bid'
  | 'highest-bidder';

export interface TutorialControlMeta {
  id: TutorialControlId;
  label: string;
  uiControlName: string;
  accentColor: string;
  summary: string;
  detail: string;
}

export const INTERACTIVE_CONTROL_HOTSPOTS: readonly TutorialControlMeta[] = [
  {
    id: 'player-card',
    label: 'PLAYER CARD',
    uiControlName: 'Player Stage & DETAILS',
    accentColor: '#35C5E8',
    summary: 'View player role, nationality, tier, and career stats.',
    detail:
      'Displays the active player on the block with their primary role, capped/overseas status, base price, and batting/bowling style. Tap DETAILS / PLAYER INFO anytime for full stats and valuation.',
  },
  {
    id: 'current-bid',
    label: 'CURRENT BID',
    uiControlName: 'Current Highest Bid',
    accentColor: '#B8F34A',
    summary: 'Shows the highest active offer on the table.',
    detail:
      'Before the first bid, this shows the player’s opening base price. Once bidding starts, it updates live to the latest valid offer.',
  },
  {
    id: 'highest-bidder',
    label: 'HIGHEST BIDDER',
    uiControlName: 'Leading Franchise Badge',
    accentColor: '#FFC94A',
    summary: 'Shows which franchise currently leads the bidding.',
    detail:
      'Highlights the franchise holding the top offer. If the timer reaches zero (or all rival teams pass), this franchise wins the player.',
  },
  {
    id: 'auction-timer',
    label: 'AUCTION TIMER',
    uiControlName: 'Countdown Clock',
    accentColor: '#FF8138',
    summary: 'Shows remaining decision time before the gavel drops.',
    detail:
      'Every valid bid resets the countdown clock. Watch for GOING ONCE and GOING TWICE! alerts as the timer enters its final seconds.',
  },
  {
    id: 'bid',
    label: 'BID',
    uiControlName: 'BID Button',
    accentColor: '#B8F34A',
    summary: 'Place an opening bid or raise the current offer.',
    detail:
      'Tapping BID places the exact next valid offer: +₹10 Lakh when the current bid is below ₹1 Cr, and +₹25 Lakh at or above ₹1 Cr. Disabled while you hold the top bid.',
  },
  {
    id: 'pass',
    label: 'PASS',
    uiControlName: 'PASS / SKIP Button',
    accentColor: '#FF5D68',
    summary: 'Withdraw from bidding on the current player.',
    detail:
      'Opts your franchise out for the rest of this player’s lot. If every rival franchise passes, the current highest bidder wins immediately.',
  },
  {
    id: 'purse',
    label: 'PURSE',
    uiControlName: 'Franchise Scoreboard & Purse',
    accentColor: '#B8F34A',
    summary: 'Track your remaining auction budget in real time.',
    detail:
      'Shows how many Crores you have left out of ₹100 Cr—plus rival franchises’ remaining purses in the top scoreboard bar.',
  },
  {
    id: 'squad',
    label: 'SQUAD',
    uiControlName: 'MY SQUAD / Squad Drawer',
    accentColor: '#35C5E8',
    summary: 'Inspect your purchased players and team balance.',
    detail:
      'Opens your franchise roster drawer showing bought players, role counts, squad slots (max 25), and overseas players used (max 8).',
  },
] as const;

const GLOBAL_TUTORIAL_SEEN_KEY = 'ipl_bidwars_onboarding_seen_v1';
const SESSION_STEP_KEY_PREFIX = 'ipl_bidwars_preauction_step_v1:';

const VALID_STEPS = new Set<OnboardingStep>(
  ONBOARDING_STEPS.map((s) => s.id)
);

/**
 * Determines whether the current `briefing` phase represents initial session entry
 * (Lot #1, no bids placed, no players resolved, and not a re-auction pool).
 * Subsequent set transitions / re-auctions go directly to the Pool Briefing screen.
 */
export function isInitialSessionOnboarding(
  auction: AuctionStateSnapshot | null | undefined
): boolean {
  if (!auction || auction.introPhase !== 'briefing') return false;
  if (auction.introPoolType === 'reauction') return false;
  if (auction.currentPlayerIndex !== 0) return false;
  if (auction.currentBid !== null) return false;
  if (auction.passedFranchiseIds.length > 0) return false;

  const hasResolvedPlayer = auction.players.some(
    (p) => p.status === 'SOLD' || p.status === 'UNSOLD'
  );
  if (hasResolvedPlayer) return false;

  const hasLiveBiddingActivity = auction.activity.some(
    (a) =>
      a.type === 'BID' ||
      a.type === 'PASS' ||
      a.type === 'SOLD' ||
      a.type === 'UNSOLD' ||
      a.type === 'SET_COMPLETED' ||
      a.type === 'AUCTION_COMPLETED'
  );
  return !hasLiveBiddingActivity;
}

export function buildSessionOnboardingKey(
  auction: AuctionStateSnapshot
): string {
  const code = (auction.roomCode || 'ROOM').trim().toUpperCase();
  const created = auction.createdAt ? auction.createdAt : 'initial';
  return `${code}:${created}`;
}

export function hasCompletedOnboardingTutorial(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(GLOBAL_TUTORIAL_SEEN_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { tutorialCompleted?: unknown };
    return parsed?.tutorialCompleted === true;
  } catch {
    return false;
  }
}

export function markOnboardingTutorialCompleted(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      GLOBAL_TUTORIAL_SEEN_KEY,
      JSON.stringify({
        tutorialCompleted: true,
        completedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadSessionOnboardingStep(
  sessionKey: string
): OnboardingStep | null {
  if (typeof window === 'undefined' || !sessionKey) return null;
  try {
    const raw = window.localStorage.getItem(
      `${SESSION_STEP_KEY_PREFIX}${sessionKey}`
    );
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { step?: unknown };
    if (
      typeof parsed?.step === 'string' &&
      VALID_STEPS.has(parsed.step as OnboardingStep)
    ) {
      return parsed.step as OnboardingStep;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSessionOnboardingStep(
  sessionKey: string,
  step: OnboardingStep
): void {
  if (typeof window === 'undefined' || !sessionKey) return;
  try {
    window.localStorage.setItem(
      `${SESSION_STEP_KEY_PREFIX}${sessionKey}`,
      JSON.stringify({
        step,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

export interface ConfiguredAuctionRules {
  startingPurseCrores: number;
  minSquadSize: number;
  maxSquadSize: number;
  maxOverseasPlayers: number;
  timerSeconds: number;
}

export function getConfiguredAuctionRules(
  auction: AuctionStateSnapshot,
  userFranchise?: AuctionFranchiseState
): ConfiguredAuctionRules {
  const sampleFranchise = userFranchise ?? auction.franchises[0];
  return {
    startingPurseCrores:
      sampleFranchise?.initialPurse ?? INITIAL_PURSE_CRORES,
    minSquadSize: sampleFranchise?.minSquad ?? DEFAULT_MIN_SQUAD_SIZE,
    maxSquadSize: sampleFranchise?.totalSlots ?? DEFAULT_MAX_SQUAD_SIZE,
    maxOverseasPlayers:
      sampleFranchise?.maxOverseas ?? MAX_OVERSEAS_PLAYERS,
    timerSeconds: auction.timerDuration || DEFAULT_TIMER_SECONDS,
  };
}
