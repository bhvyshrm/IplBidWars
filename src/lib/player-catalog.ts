import seedPlayersData from '@/db/seeds/players.seed.json';
import { getSetMeta } from '@/lib/auction-rules';
import { generateDeterministicAvatarConfig } from '@/lib/avatar-system';
import { resolvePlayerValuationMetadata } from '@/lib/player-valuations';
import type { PlayerCategoryRole } from '@/db/schema';
import type { Player, PlayerRole } from '@/lib/types';

type RawSeedEntry = (typeof seedPlayersData)[number];

function mapRoleToUi(role: PlayerCategoryRole): PlayerRole {
  return role === 'All-rounder' ? 'All-Rounder' : role;
}

/**
 * Client-safe canonical 300-player catalog built from the official PDF seed dataset.
 * Sorted with marquee ₹2 Cr sets first, then set order (A-N, P), matching DB initialization order.
 */
export const AUCTION_PLAYER_CATALOG: Player[] = [...(seedPlayersData as RawSeedEntry[])]
  .sort((a, b) => {
    const priceDiff = b.basePrice - a.basePrice;
    if (priceDiff !== 0) return priceDiff;
    const setDiff =
      (getSetMeta(a.setCode)?.order ?? 50) - (getSetMeta(b.setCode)?.order ?? 50);
    if (setDiff !== 0) return setDiff;
    return a.playerCode.localeCompare(b.playerCode);
  })
  .map((entry) => {
    const role = entry.primaryRole as PlayerCategoryRole;
    const valuation = resolvePlayerValuationMetadata({
      playerCode: entry.playerCode,
      fullName: entry.fullName,
      setCode: entry.setCode,
      primaryRole: role,
      basePriceCrores: entry.basePrice,
      isOverseas: entry.isOverseas,
      isCapped: entry.isCapped,
    });
    const avatarConfig =
      entry.avatarConfig ??
      generateDeterministicAvatarConfig({
        playerCode: entry.playerCode,
        fullName: entry.fullName,
        primaryRole: entry.primaryRole,
        playerTier: entry.playerTier,
        isOverseas: entry.isOverseas,
        cappedStatus: entry.cappedStatus,
      });

    return {
      id: entry.playerCode,
      playerCode: entry.playerCode,
      name: entry.fullName,
      setCode: entry.setCode,
      setCategory: entry.setCategory,
      playerTier: entry.playerTier,
      role: mapRoleToUi(role),
      subRole: entry.bowlingStyle
        ? `${entry.battingStyle} • ${entry.bowlingStyle}`
        : entry.battingStyle,
      nationality: entry.nationality,
      isOverseas: entry.isOverseas,
      age: null,
      battingStyle: entry.battingStyle,
      bowlingStyle: entry.bowlingStyle ?? null,
      cappedStatus: entry.cappedStatus,
      isCapped: entry.isCapped,
      basePrice: entry.basePrice,
      basePriceInr: entry.basePriceInr,
      priceTier: entry.priceTier,
      pricingReason: entry.pricingReason,
      avatarId: entry.avatarId || avatarConfig.avatarId,
      avatarConfig: avatarConfig as Player['avatarConfig'],
      status: 'UPCOMING',
      marqueeTier:
        valuation.auctionTier === 'MARQUEE'
          ? 'Marquee Elite'
          : entry.basePrice >= 2
          ? 'Premium Tier (₹2 Cr)'
          : entry.basePrice >= 1
          ? 'Established Tier (₹1 Cr)'
          : 'Emerging Tier (₹50 L)',
      auctionTier: valuation.auctionTier,
      playerRating: valuation.playerRating,
      reputationScore: valuation.reputationScore,
      battingImpact: valuation.battingImpact,
      bowlingImpact: valuation.bowlingImpact,
      allRoundValue: valuation.allRoundValue,
      consistencyScore: valuation.consistencyScore,
      roleScarcity: valuation.roleScarcity,
      expectedAuctionValue: valuation.expectedAuctionValue,
      minimumCompetitiveValue: valuation.minimumCompetitiveValue,
      maximumCompetitiveValue: valuation.maximumCompetitiveValue,
      accentColor:
        role === 'Wicketkeeper'
          ? '#35C5E8'
          : role === 'Batter'
          ? '#B8F34A'
          : role === 'All-rounder'
          ? '#FFC94A'
          : role === 'Spinner'
          ? '#A855F7'
          : '#FF8138',
    };
  });
