import type {
  AiDifficulty,
  AuctionActivityMetadata,
  AuctionEventType,
  GameMode,
  PoolIntroPhase,
  PoolIntroType,
} from '@/db/schema';
import type { Player } from '@/lib/types';

export type LiveAuctionStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'SOLD'
  | 'UNSOLD'
  | 'SET_COMPLETED'
  | 'COMPLETED';

export type AuctionActivityType =
  | 'LOT_OPEN'
  | 'AI_CONSIDERING'
  | 'BID'
  | 'PASS'
  | 'SOLD'
  | 'UNSOLD'
  | 'PAUSED'
  | 'RESUMED'
  | 'PARTICIPANT_JOINED'
  | 'PARTICIPANT_LEFT'
  | 'PARTICIPANT_RECONNECTED'
  | 'PARTICIPANT_DISCONNECTED'
  | 'SET_COMPLETED'
  | 'AUCTION_COMPLETED';

export interface PurchasedPlayerRecord {
  playerId: string;
  price: number;
}

export interface SetOUnsoldEntry {
  playerId: string;
  playerCode: string;
  playerName: string;
  originalSet: string;
  nationality: string;
  primaryRole: string;
  playerStatus: string;
  basePrice: number;
  basePriceInr: number;
  auctionRemarks: string;
  createdAt: string;
}

export interface AuctionFranchiseState {
  id: string;
  name: string;
  shortName: string;
  city: string;
  motto: string;
  homeGround: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  secondaryTextColor?: string;
  accentColor: string;
  initialPurse: number;
  initialPurseInr: number;
  purse: number;
  purseInr: number;
  spent: number;
  spentInr: number;
  totalSlots: number;
  minSquad: number;
  maxOverseas: number;
  slotsFilled: number;
  overseasFilled: number;
  purchasedPlayers: PurchasedPlayerRecord[];
  participantId: string | null;
  managerName: string | null;
  isOnline: boolean;
  isAi?: boolean;
  aiIdentifier?: string | null;
  aiDifficulty?: AiDifficulty | null;
  participantStatus?: string;
}

export interface AuctionPlayerState {
  id: string;
  status: Player['status'];
  soldPrice?: number;
  soldToFranchiseId?: string;
}

export interface AuctionActivityItem {
  id: string;
  timestamp: string;
  type: AuctionActivityType;
  playerId?: string;
  playerName?: string;
  franchiseId?: string;
  actorName?: string;
  isAi?: boolean;
  previousAmount?: number | null;
  amount?: number | null;
  sequenceInLot?: number;
  message: string;
  metadata?: AuctionActivityMetadata | null;
}

export interface AuctionEventItem {
  id: string;
  timestamp: string;
  sequenceNumber: number;
  type: AuctionEventType;
  playerId?: string;
  playerName?: string;
  franchiseId?: string;
  participantId?: string;
  actorName?: string;
  isAi?: boolean;
  previousAmount?: number | null;
  amount?: number | null;
  sequenceInLot?: number;
  message: string;
  metadata?: AuctionActivityMetadata | null;
}

export interface AuctionOutcome {
  type: 'SOLD' | 'UNSOLD';
  playerId: string;
  price: number;
  franchiseId?: string;
}

export interface SetOrderProgress {
  setCode: string;
  randomizedPlayerIds: string[];
  currentPosition: number;
  status: 'active' | 'completed';
}

export interface CompletedSetSummary {
  setCode: string;
  setName: string;
  setCategory: string;
  totalPlayers: number;
  soldPlayers: number;
  unsoldPlayers: number;
  remainingInSet: number;
  remainingInPool: number;
  totalAmountSpent: number;
}

export interface NextSetSummary {
  code: string;
  name: string;
  category: string;
  playerTier: string;
  totalPlayers: number;
  remainingPlayers: number;
}

export interface SoloAiInsight {
  playerId: string;
  overallQualityScore: number;
  confidenceLevel: 'low' | 'medium' | 'high';
  dataCompleteness: number;
  hasVerifiedStats: boolean;
  bowlingCategory: 'pace' | 'spin' | 'none';
  battingScore: number;
  bowlingScore: number;
  allRoundScore: number;
  wicketkeepingScore: number;
  recentFormScore: number | null;
  iplSuitabilityScore: number;
  versatilityScore: number;
  riskScore: number;
  strengths: string[];
  concerns: string[];
  explanation: string;
  scarcity: {
    roleRemainingCount: number;
    paceRemainingCount: number;
    spinRemainingCount: number;
    relevantAlternativesCount: number;
    scarcityScore: number;
    isRoleScarce: boolean;
    reason: string;
  };
  humanSquadNeeds?: {
    missingRoles: string[];
    weakRoles: string[];
    insufficientBowlingDepth: boolean;
    insufficientBattingDepth: boolean;
    missingWicketkeeper: boolean;
    missingSpinOption: boolean;
    missingPaceOption: boolean;
    roleNeedScoreForCurrentPlayer: number;
    countsByRole?: Record<string, number>;
    paceBowlers?: number;
    spinners?: number;
    overseasPlayers?: number;
    indianPlayers?: number;
    cappedPlayers?: number;
    uncappedPlayers?: number;
    expectedRoleFit?: 'core_starter' | 'key_specialist' | 'squad_depth' | 'redundant';
    recommendedFitSummary?: string;
  };
  aiPublicSquadFits?: {
    franchiseId: string;
    shortName: string;
    slotsFilled: number;
    remainingSlots: number;
    overseasFilled: number;
    missingRoles: string[];
    missingWicketkeeper: boolean;
    missingSpinOption: boolean;
    missingPaceOption: boolean;
    personalityName: string;
  }[];
}

export interface AuctionStateSnapshot {
  roomId: string;
  roomCode: string;
  gameMode?: GameMode;
  aiDifficulty?: AiDifficulty | null;
  humanParticipantId?: string | null;
  humanFranchiseId?: string | null;
  stateVersion?: number;
  nextAiActionAt?: string | null;
  aiPendingFranchiseId?: string | null;
  timerExpiresAt?: string | null;
  introPhase?: PoolIntroPhase;
  introPoolType?: PoolIntroType | null;
  introPoolCode?: string | null;
  introCountdownEndsAt?: string | null;
  createdAt?: string;
  status: LiveAuctionStatus;
  currentSetCode: string | null;
  currentPlayerIndex: number;
  currentPlayerId: string;
  currentBid: number | null;
  previousBid: number | null;
  leadingFranchiseId: string | null;
  leadingParticipantId: string | null;
  bidIncrement: number;
  nextValidBid: number;
  timerDuration: number;
  remainingSeconds: number;
  hammerStage: 0 | 1 | 2 | 3;
  passedFranchiseIds: string[];
  franchises: AuctionFranchiseState[];
  players: AuctionPlayerState[];
  setOrders: SetOrderProgress[];
  completedSetSummary: CompletedSetSummary | null;
  nextSetSummary: NextSetSummary | null;
  setOUnSoldLog: SetOUnsoldEntry[];
  activity: AuctionActivityItem[];
  lastOutcome: AuctionOutcome | null;
  soloInsight?: SoloAiInsight | null;
  serverNow?: string;
  updatedAt: string;
}

export interface AuctionTimerPayload {
  roomId: string;
  remainingSeconds: number;
  hammerStage: 0 | 1 | 2 | 3;
  status: LiveAuctionStatus;
}
