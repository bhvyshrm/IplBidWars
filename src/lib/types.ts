import type { CartoonAvatarConfig } from '@/lib/avatar-system';
import type { PlayerAuctionTier } from '@/db/schema';

export type PlayerRole =
  | 'Batter'
  | 'Bowler'
  | 'All-Rounder'
  | 'Wicketkeeper'
  | 'Spinner';

export interface PlayerStats {
  matches?: number;
  runs?: number;
  strikeRate?: number;
  average?: number;
  hundreds?: number;
  fifties?: number;
  wickets?: number;
  economy?: number;
  bestFigures?: string;
  catches?: number;
  stumpings?: number;
  source?: string;
  verifiedAt?: string;
}

export interface Player {
  id: string;
  playerCode?: string | null;
  name: string;
  setCode?: string;
  setCategory?: string;
  playerTier?: string;
  role: PlayerRole;
  subRole?: string;
  nationality: string;
  isOverseas: boolean;
  age?: number | null;
  battingStyle: string;
  bowlingStyle?: string | null;
  cappedStatus?: string;
  isCapped?: boolean;
  basePrice: number; // In Crores (e.g., 2.0, 1.0, 0.5)
  basePriceInr?: number; // In Rupees (20000000, 10000000, 5000000)
  priceTier?: string;
  pricingReason?: string;
  avatarId?: string;
  avatarConfig?: CartoonAvatarConfig | null;
  currentBid?: number;
  status: 'UPCOMING' | 'IN_AUCTION' | 'SOLD' | 'UNSOLD';
  soldPrice?: number;
  soldToFranchiseId?: string;
  stats?: PlayerStats | null;
  previousFranchise?: string | null;
  profileImageUrl?: string | null;
  marqueeTier?: string;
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
  accentColor?: string;
}

export interface Franchise {
  id: string;
  name: string;
  shortName: string;
  city: string;
  motto: string;
  homeGround: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  accentColor: string;
  purse: number; // In Crores, e.g. 100.0
  spent: number;
  totalSlots: number;
  maxOverseas: number;
  slotsFilled: number;
  overseasFilled: number;
  starPlayers?: string[];
  claimedBy?: string; // username if claimed
}

export interface BidEvent {
  id: string;
  timestamp: string;
  playerId: string;
  bidderUsername: string;
  franchiseId: string;
  amount: number;
  type: 'BID' | 'HAMMER_1' | 'HAMMER_2' | 'HAMMER_FINAL' | 'SOLD' | 'UNSOLD' | 'OUTBID';
  message: string;
}

export interface Participant {
  id: string;
  username: string;
  isHost: boolean;
  franchiseId?: string;
  isReady: boolean;
  isOnline: boolean;
  pingMs: number;
  avatarSeed: string;
}

export interface AuctionRoomSettings {
  id: string;
  code: string;
  name: string;
  hostUsername: string;
  status: 'LOBBY' | 'IN_PROGRESS' | 'PAUSED' | 'COMPLETED';
  purseAmount: number; // e.g. 100 or 120
  timerSeconds: number; // e.g. 15
  minSquad: number; // 18
  maxSquad: number; // 25
  maxOverseas: number; // 8
  auctionType: 'Mega Auction' | 'Mini Auction' | 'Rapid Blitz' | 'Custom';
  privacy: 'Private' | 'Public';
  participants: Participant[];
  currentRound: string;
  totalPlayersCount: number;
}
