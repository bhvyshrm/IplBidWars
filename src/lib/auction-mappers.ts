import type { AuctionPlayerStatus, PlayerCategoryRole } from '@/db/schema';
import {
  calculateNextValidBid,
  croresToInr,
  formatCroresShort,
  getNextBidIncrement,
  getPriceTierFromBasePrice,
  inrToCrores,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import { generateDeterministicAvatarConfig } from '@/lib/avatar-system';
import type {
  PublicAuctionSessionSnapshot,
  SerializedAuctionPlayer,
} from '@/lib/services/auction-service';
import type {
  AuctionActivityItem,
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
  const lakhs = Math.round(basePrice * 100);
  if (lakhs >= 200) return 'Premium Tier (₹2 Cr)';
  if (lakhs >= 100) return 'Established Tier (₹1 Cr)';
  return 'Emerging Tier (₹50 L)';
}

function getAccentColorForRole(role: PlayerCategoryRole): string {
  switch (role) {
    case 'Wicketkeeper':
      return '#35C5E8';
    case 'Batter':
      return '#B8F34A';
    case 'All-rounder':
      return '#FFC94A';
    case 'Spinner':
      return '#A855F7';
    case 'Bowler':
      return '#FF8138';
  }
}

export function mapSessionPlayerToUiPlayer(
  sp: SerializedAuctionPlayer
): Player {
  const avatarConfig =
    sp.avatarConfig ??
    generateDeterministicAvatarConfig({
      playerCode: sp.playerCode,
      fullName: sp.fullName,
      primaryRole: sp.primaryRole,
      playerTier: sp.playerTier,
      isOverseas: sp.isOverseas,
      cappedStatus: sp.cappedStatus,
    });

  return {
    id: sp.playerId,
    playerCode: sp.playerCode,
    name: sp.fullName,
    setCode: sp.setCode,
    setCategory: sp.setCategory,
    playerTier: sp.playerTier,
    role: mapDbRoleToUiRole(sp.primaryRole),
    subRole: sp.bowlingStyle
      ? `${sp.battingStyle} • ${sp.bowlingStyle}`
      : sp.battingStyle,
    nationality: sp.nationality,
    isOverseas: sp.isOverseas,
    age: sp.age,
    battingStyle: sp.battingStyle,
    bowlingStyle: sp.bowlingStyle,
    cappedStatus: sp.cappedStatus,
    isCapped: sp.isCapped,
    basePrice: sp.basePrice,
    basePriceInr: sp.basePriceInr,
    priceTier: sp.priceTier || getPriceTierFromBasePrice(sp.basePrice),
    pricingReason: sp.pricingReason,
    avatarId: sp.avatarId || avatarConfig.avatarId,
    avatarConfig,
    status: mapAuctionPlayerStatusToUi(sp.status),
    soldPrice: sp.finalSellingPrice ?? undefined,
    soldToFranchiseId: sp.winningFranchiseId ?? undefined,
    stats: sp.stats,
    previousFranchise: sp.previousFranchise,
    profileImageUrl: sp.profileImageUrl,
    marqueeTier:
      sp.auctionTier === 'MARQUEE'
        ? 'Marquee Elite'
        : getTierLabelFromBasePrice(sp.basePrice),
    auctionTier: sp.auctionTier,
    playerRating: sp.playerRating,
    reputationScore: sp.reputationScore,
    battingImpact: sp.battingImpact,
    bowlingImpact: sp.bowlingImpact,
    allRoundValue: sp.allRoundValue,
    consistencyScore: sp.consistencyScore,
    roleScarcity: sp.roleScarcity,
    expectedAuctionValue: sp.expectedAuctionValue,
    minimumCompetitiveValue: sp.minimumCompetitiveValue,
    maximumCompetitiveValue: sp.maximumCompetitiveValue,
    accentColor: getAccentColorForRole(sp.primaryRole),
  };
}

function mapSessionStatusToLiveStatus(
  sessionStatus: PublicAuctionSessionSnapshot['status'],
  currentPlayerStatus?: AuctionPlayerStatus
): LiveAuctionStatus {
  if (sessionStatus === 'completed') return 'COMPLETED';
  if (sessionStatus === 'set_completed') return 'SET_COMPLETED';
  if (sessionStatus === 'paused') return 'PAUSED';
  if (currentPlayerStatus === 'sold') return 'SOLD';
  if (currentPlayerStatus === 'unsold') return 'UNSOLD';
  return 'ACTIVE';
}

export function mapSessionToAuctionStateSnapshot(
  session: PublicAuctionSessionSnapshot
): AuctionStateSnapshot {
  const activeIdx = session.players.findIndex((p) => p.status === 'active');
  const seqIdx = session.players.findIndex(
    (p) => p.sequenceNumber === session.currentLotSequence
  );
  const currentIdx = Math.max(0, activeIdx !== -1 ? activeIdx : seqIdx);
  const currentPlayer = session.players[currentIdx] ?? session.players[0];

  const playerById = new Map(session.players.map((p) => [p.playerId, p]));

  const purchasedByFranchise = new Map<
    string,
    { playerId: string; price: number; isOverseas: boolean }[]
  >();
  for (const p of session.players) {
    if (p.status === 'sold' && p.winningFranchiseId && p.finalSellingPrice !== null) {
      const list = purchasedByFranchise.get(p.winningFranchiseId) ?? [];
      list.push({
        playerId: p.playerId,
        price: p.finalSellingPrice,
        isOverseas: p.isOverseas,
      });
      purchasedByFranchise.set(p.winningFranchiseId, list);
    }
  }

  const franchises: AuctionFranchiseState[] = session.franchises.map((f) => {
    const purchases = purchasedByFranchise.get(f.franchiseId) ?? [];
    const overseasFilled = purchases.filter((item) => item.isOverseas).length;
    const initialPurseInr = f.initialPurseInr || croresToInr(f.initialPurse);
    const purseInr = f.remainingPurseInr ?? croresToInr(f.remainingPurse);
    const spentInr = f.spentInr ?? Math.max(0, initialPurseInr - purseInr);
    return {
      id: f.franchiseId,
      name: f.name,
      shortName: f.shortName,
      city: f.city,
      motto: f.motto,
      homeGround: f.homeGround,
      primaryColor: f.primaryColor,
      secondaryColor: f.secondaryColor,
      textColor: f.textColor,
      secondaryTextColor: f.secondaryTextColor,
      accentColor: f.accentColor,
      initialPurse: inrToCrores(initialPurseInr),
      initialPurseInr,
      purse: inrToCrores(purseInr),
      purseInr,
      spent: inrToCrores(spentInr),
      spentInr,
      totalSlots: session.maxSquadSize,
      minSquad: session.minSquadSize,
      maxOverseas: MAX_OVERSEAS_PLAYERS,
      slotsFilled: f.playersPurchased,
      overseasFilled,
      purchasedPlayers: purchases.map(({ playerId, price }) => ({
        playerId,
        price,
      })),
      participantId: f.participantId,
      managerName: f.managerName,
      isOnline: f.isOnline,
      isAi: f.isAi,
      aiIdentifier: f.aiIdentifier,
      aiDifficulty: f.aiDifficulty,
      participantStatus: f.participantStatus,
    };
  });

  const franchiseById = new Map(franchises.map((f) => [f.id, f]));

  const players: AuctionPlayerState[] = session.players.map((p) => ({
    id: p.playerId,
    status: mapAuctionPlayerStatusToUi(p.status),
    soldPrice: p.finalSellingPrice ?? undefined,
    soldToFranchiseId: p.winningFranchiseId ?? undefined,
  }));

  const currentBid =
    currentPlayer?.status === 'sold'
      ? currentPlayer.finalSellingPrice
      : session.currentBid;
  const leadingFranchiseId =
    currentPlayer?.status === 'sold'
      ? currentPlayer.winningFranchiseId
      : session.leadingFranchiseId;
  const leadingParticipantId =
    currentPlayer?.status === 'sold'
      ? null
      : session.leadingParticipantId;

  const nextValidBid = currentPlayer
    ? calculateNextValidBid(currentBid, currentPlayer.basePrice)
    : 0;
  const bidIncrement =
    currentBid !== null
      ? getNextBidIncrement(currentBid)
      : currentPlayer
      ? getNextBidIncrement(currentPlayer.basePrice)
      : 0.1;

  const bidActivities: AuctionActivityItem[] = session.recentBids.map((b) => {
    const f = franchiseById.get(b.franchiseId);
    const p = playerById.get(b.playerId);
    const bidder = b.bidderUsername || f?.managerName || f?.shortName || b.franchiseId;
    return {
      id: b.id,
      timestamp: new Date(b.createdAt).toTimeString().slice(0, 8),
      type: 'BID',
      playerId: b.playerId,
      playerName: p?.fullName ?? 'Player',
      franchiseId: b.franchiseId,
      actorName: bidder,
      isAi: f?.isAi ?? false,
      previousAmount: b.previousBidAmount,
      amount: b.bidAmount,
      sequenceInLot: b.sequenceInLot,
      message:
        b.previousBidAmount === null
          ? `${bidder} (${f?.shortName ?? b.franchiseId}) opened bidding on ${p?.fullName ?? 'player'} at ${formatCroresShort(b.bidAmount)}`
          : `${bidder} (${f?.shortName ?? b.franchiseId}) bid ${formatCroresShort(b.bidAmount)} on ${p?.fullName ?? 'player'} (from ${formatCroresShort(b.previousBidAmount)})`,
    };
  });

  const openingActivity: AuctionActivityItem[] = currentPlayer
    ? [
        {
          id: `init-${session.id}-${currentPlayer.sequenceNumber}`,
          timestamp: new Date(session.startedAt).toTimeString().slice(0, 8),
          type: 'LOT_OPEN',
          playerId: currentPlayer.playerId,
          playerName: currentPlayer.fullName,
          amount: currentPlayer.basePrice,
          message: `Lot #${currentPlayer.sequenceNumber}: ${currentPlayer.fullName} (${currentPlayer.playerCode ?? `Set ${currentPlayer.setCode}`}) at base price ${formatCroresShort(currentPlayer.basePrice)}.`,
        },
      ]
    : [];

  const liveStatus = mapSessionStatusToLiveStatus(
    session.status,
    currentPlayer?.status
  );

  const lastOutcome =
    liveStatus === 'SOLD' && currentPlayer && currentPlayer.winningFranchiseId
      ? {
          type: 'SOLD' as const,
          playerId: currentPlayer.playerId,
          price: currentPlayer.finalSellingPrice ?? currentPlayer.basePrice,
          franchiseId: currentPlayer.winningFranchiseId,
        }
      : liveStatus === 'UNSOLD' && currentPlayer
      ? {
          type: 'UNSOLD' as const,
          playerId: currentPlayer.playerId,
          price: 0,
        }
      : null;

  const referenceNowMs =
    session.serverNow && !Number.isNaN(Date.parse(session.serverNow))
      ? Date.parse(session.serverNow)
      : Date.now();

  const computedRemainingSeconds =
    liveStatus === 'SOLD' ||
    liveStatus === 'UNSOLD' ||
    liveStatus === 'SET_COMPLETED' ||
    liveStatus === 'COMPLETED'
      ? 0
      : session.gameMode === 'single_player' && session.timerExpiresAt
      ? Math.max(
          0,
          Math.min(
            session.auctionTimerDuration,
            Math.ceil((Date.parse(session.timerExpiresAt) - referenceNowMs) / 1000)
          )
        )
      : session.auctionTimerDuration;

  const computedHammerStage: 0 | 1 | 2 | 3 =
    liveStatus === 'SOLD'
      ? 3
      : liveStatus === 'ACTIVE' && computedRemainingSeconds <= 3
      ? 2
      : liveStatus === 'ACTIVE' &&
        computedRemainingSeconds <=
          Math.max(4, Math.floor(session.auctionTimerDuration * 0.4))
      ? 1
      : 0;

  const mergedActivity =
    session.activity && session.activity.length > 0
      ? session.activity.slice(0, 60)
      : [...bidActivities, ...openingActivity].slice(0, 60);

  return {
    roomId: session.roomId,
    roomCode: session.roomCode,
    gameMode: session.gameMode,
    aiDifficulty: session.aiDifficulty,
    humanParticipantId: session.humanParticipantId,
    humanFranchiseId: session.humanFranchiseId,
    stateVersion: session.stateVersion,
    nextAiActionAt: session.nextAiActionAt,
    aiPendingFranchiseId: session.aiPendingFranchiseId,
    timerExpiresAt: session.timerExpiresAt,
    createdAt: session.createdAt,
    status: liveStatus,
    currentSetCode: session.currentSetCode ?? currentPlayer?.setCode ?? null,
    currentPlayerIndex: currentIdx,
    currentPlayerId: currentPlayer?.playerId ?? '',
    currentBid: currentBid ?? null,
    previousBid: session.previousBid ?? null,
    leadingFranchiseId: leadingFranchiseId ?? null,
    leadingParticipantId: leadingParticipantId ?? null,
    bidIncrement,
    nextValidBid,
    timerDuration: session.auctionTimerDuration,
    remainingSeconds: computedRemainingSeconds,
    hammerStage: computedHammerStage,
    passedFranchiseIds: session.passedFranchiseIds ?? [],
    franchises,
    players,
    setOrders: session.setOrders ?? [],
    completedSetSummary: session.completedSetSummary ?? null,
    nextSetSummary: session.nextSetSummary ?? null,
    setOUnSoldLog: session.setOUnSoldLog ?? [],
    activity: mergedActivity,
    lastOutcome,
    soloInsight: session.soloInsight ?? null,
    serverNow: session.serverNow,
    updatedAt: session.updatedAt,
  };
}
