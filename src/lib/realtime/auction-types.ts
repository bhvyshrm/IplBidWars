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
  previousAmount?: number | null;
  amount?: number | null;
  sequenceInLot?: number;
  message: string;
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

export interface AuctionStateSnapshot {
  roomId: string;
  roomCode: string;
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
  updatedAt: string;
}

export interface AuctionTimerPayload {
  roomId: string;
  remainingSeconds: number;
  hammerStage: 0 | 1 | 2 | 3;
  status: LiveAuctionStatus;
}
