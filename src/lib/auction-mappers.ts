import type { AuctionPlayerStatus, PlayerCategoryRole } from '@/db/schema';
import type {
  PublicAuctionSessionSnapshot,
  SerializedAuctionPlayer,
} from '@/lib/services/auction-service';
import type {
  AuctionFranchiseState,
  AuctionPlayerState,
  AuctionStateSnapshot,
  LiveAuctionStatus,
} from '@/lib/realtime/auction-types';
import type { Player, PlayerRole } from '@/lib/types';

export function mapDbRoleToUiRole(role: PlayerCategoryRole): PlayerRole {
  return role === 'All-rounder' ? 'All-Rounder' : role;
}

export function mapAuctionPlayerStatusToUi(
  status: AuctionPlayerStatus
): Player['status'] {
  switch (status) {
    case 'active':
      return 'IN_AUCTION';
    case 'sold':
      return 'SOLD';
    case 'unsold':
      return 'UNSOLD';
    case 'upcoming':
    default:
      return 'UPCOMING';
  }
}

export function getTierLabelFromBasePrice(basePrice: number): string {
  if (basePrice >= 2.0) return 'Marquee Tier (₹2.00 Cr)';
  if (basePrice >= 1.5) return 'Tier 1 (₹1.50 Cr)';
  if (basePrice >= 1.0) return 'Tier 2 (₹1.00 Cr)';
  if (basePrice >= 0.75) return 'Tier 3 (₹75 L)';
  if (basePrice >= 0.5) return 'Tier 4 (₹50 L)';
  return `Base Tier`;
}

function getAccentColorForRole(role: PlayerCategoryRole): string {
  switch (role) {
    case 'Wicketkeeper':
      return '#35C5E8';
    case 'Batter':
      return '#B8F34A';
    case 'All-rounder':
      return '#FFC94A';
    case 'Bowler':
      return '#FF8138';
  }
}

export function mapSessionPlayerToUiPlayer(
  sp: SerializedAuctionPlayer
): Player {
  return {
    id: sp.playerId,
    name: sp.fullName,
    role: mapDbRoleToUiRole(sp.primaryRole),
    subRole: sp.bowlingStyle
      ? `${sp.battingStyle} • ${sp.bowlingStyle}`
      : sp.battingStyle,
    nationality: sp.nationality,
    isOverseas: sp.isOverseas,
    age: sp.age,
    battingStyle: sp.battingStyle,
    bowlingStyle: sp.bowlingStyle,
    basePrice: sp.basePrice,
    status: mapAuctionPlayerStatusToUi(sp.status),
    soldPrice: sp.finalSellingPrice ?? undefined,
    soldToFranchiseId: sp.winningFranchiseId ?? undefined,
    stats: sp.stats,
    previousFranchise: sp.previousFranchise,
    profileImageUrl: sp.profileImageUrl,
    marqueeTier: getTierLabelFromBasePrice(sp.basePrice),
    accentColor: getAccentColorForRole(sp.primaryRole),
  };
}

function mapSessionStatusToLiveStatus(
  status: PublicAuctionSessionSnapshot['status']
): LiveAuctionStatus {
  switch (status) {
    case 'paused':
      return 'PAUSED';
    case 'completed':
      return 'COMPLETED';
    case 'initializing':
    case 'active':
    default:
      return 'ACTIVE';
  }
}

export function mapSessionToAuctionStateSnapshot(
  session: PublicAuctionSessionSnapshot
): AuctionStateSnapshot {
  const currentIdx = Math.max(
    0,
    session.players.findIndex(
      (p) =>
        p.status === 'active' ||
        p.sequenceNumber === session.currentLotSequence
    )
  );
  const currentPlayer = session.players[currentIdx] ?? session.players[0];

  const franchises: AuctionFranchiseState[] = session.franchises.map((f) => ({
    id: f.franchiseId,
    name: f.name,
    shortName: f.shortName,
    city: f.city,
    motto: f.motto,
    homeGround: f.homeGround,
    primaryColor: f.primaryColor,
    secondaryColor: f.secondaryColor,
    textColor: f.textColor,
    accentColor: f.accentColor,
    purse: f.remainingPurse,
    spent: Number((f.initialPurse - f.remainingPurse).toFixed(2)),
    totalSlots: session.maxSquadSize,
    minSquad: session.minSquadSize,
    maxOverseas: 8,
    slotsFilled: f.playersPurchased,
    overseasFilled: 0,
    purchasedPlayers: [],
    participantId: f.participantId,
    managerName: f.managerName,
    isOnline: f.isOnline,
  }));

  const players: AuctionPlayerState[] = session.players.map((p) => ({
    id: p.playerId,
    status: mapAuctionPlayerStatusToUi(p.status),
    soldPrice: p.finalSellingPrice ?? undefined,
    soldToFranchiseId: p.winningFranchiseId ?? undefined,
  }));

  return {
    roomId: session.roomId,
    roomCode: session.roomCode,
    status: mapSessionStatusToLiveStatus(session.status),
    currentPlayerIndex: currentIdx,
    currentPlayerId: currentPlayer?.playerId ?? '',
    currentBid: null,
    previousBid: null,
    leadingFranchiseId: null,
    leadingParticipantId: null,
    bidIncrement: session.bidIncrement,
    nextValidBid: currentPlayer?.basePrice ?? 0,
    timerDuration: session.auctionTimerDuration,
    remainingSeconds: session.auctionTimerDuration,
    hammerStage: 0,
    passedFranchiseIds: [],
    franchises,
    players,
    activity: currentPlayer
      ? [
          {
            id: `init-${session.id}`,
            timestamp: new Date(session.startedAt).toTimeString().slice(0, 8),
            type: 'LOT_OPEN',
            playerId: currentPlayer.playerId,
            playerName: currentPlayer.fullName,
            amount: currentPlayer.basePrice,
            message: `Auction initialized for ${currentPlayer.fullName} (Player ${currentIdx + 1} of ${session.totalPlayers}).`,
          },
        ]
      : [],
    lastOutcome: null,
    updatedAt: session.startedAt,
  };
}
