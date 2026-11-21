export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export interface PlayerStats {
  matches: number;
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
}

export interface Player {
  id: string;
  name: string;
  role: PlayerRole;
  subRole: string; // e.g. 'Top-Order Aggressor', 'Express Pacer', 'Pinch-Hitter / Finisher', 'Wrist Spinner'
  nationality: string;
  isOverseas: boolean;
  age: number;
  battingStyle: string;
  bowlingStyle: string;
  basePrice: number; // In Crores (e.g., 2.0)
  currentBid?: number;
  status: 'UPCOMING' | 'IN_AUCTION' | 'SOLD' | 'UNSOLD';
  soldPrice?: number;
  soldToFranchiseId?: string;
  stats: PlayerStats;
  previousFranchise?: string;
  marqueeTier: 'Marquee Set 1' | 'Marquee Set 2' | 'Set 3 Batters' | 'Set 4 All-Rounders' | 'Set 5 Fast Bowlers' | 'Set 6 Spinners' | 'Accelerated Round';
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
