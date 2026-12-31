import {
  croresToLakhs,
  inrToCrores,
  lakhsToCrores,
  MAX_OVERSEAS_PLAYERS,
} from '@/lib/auction-rules';
import {
  mapDbRoleToUiRole,
  mapSessionPlayerToUiPlayer,
} from '@/lib/auction-mappers';
import type { PublicAuctionSessionSnapshot } from '@/lib/services/auction-service';
import type { Player, PlayerRole } from '@/lib/types';

export interface DerivedStandingSigning {
  playerId: string;
  name: string;
  price: number;
}

export interface DerivedFranchiseStanding {
  franchiseId: string;
  name: string;
  shortName: string;
  managerName: string;
  primaryColor: string;
  secondaryColor: string;
  textColor: string;
  isAi: boolean;
  spent: number;
  remainingPurse: number;
  playersPurchased: number;
  totalSlots: number;
  overseasFilled: number;
  maxOverseas: number;
  topSignings: DerivedStandingSigning[];
}

export interface DerivedUnsoldPlayer {
  playerId: string;
  name: string;
  role: PlayerRole;
  nationality: string;
  isOverseas: boolean;
  basePrice: number;
  setCode: string;
  cappedStatus: string;
}

export interface DerivedAuctionResultsSummary {
  standings: DerivedFranchiseStanding[];
  records: {
    mostExpensiveSignee: {
      playerName: string;
      franchiseName: string;
      amount: number;
    } | null;
    highestOverseasPurchase: {
      playerName: string;
      franchiseName: string;
      amount: number;
    } | null;
    mostPlayersAcquired: {
      franchiseName: string;
      count: number;
      spent: number;
    } | null;
    biggestRemainingPurse: {
      franchiseName: string;
      amount: number;
    } | null;
  };
  unsoldPool: DerivedUnsoldPlayer[];
  totalSoldPlayers: number;
  totalSpent: number;
  totalPlayers: number;
}

export interface DerivedSquadPlayer extends Player {
  boughtFor: number;
}

export interface DerivedFranchiseSquadSummary {
  franchise: {
    franchiseId: string;
    name: string;
    shortName: string;
    city: string;
    motto: string;
    homeGround: string;
    managerName: string;
    primaryColor: string;
    secondaryColor: string;
    textColor: string;
    isAi: boolean;
    totalSlots: number;
    maxOverseas: number;
  };
  squadPlayers: DerivedSquadPlayer[];
  totalSpent: number;
  remainingPurse: number;
  remainingSlots: number;
  overseasCount: number;
  avgRemainingPerSlot: number;
}

function roundCrores(value: number): number {
  return lakhsToCrores(croresToLakhs(value));
}

function toPlayerRole(rawRole: string): PlayerRole {
  const normalized = rawRole.trim();
  if (
    normalized === 'Batter' ||
    normalized === 'Bowler' ||
    normalized === 'Spinner' ||
    normalized === 'All-Rounder' ||
    normalized === 'All-rounder' ||
    normalized === 'Wicketkeeper'
  ) {
    return mapDbRoleToUiRole(normalized);
  }
  return 'Batter';
}

export function deriveAuctionResultsSummary(
  session: PublicAuctionSessionSnapshot
): DerivedAuctionResultsSummary {
  const franchiseNameById = new Map<string, string>(
    session.franchises.map((f) => [f.franchiseId, f.name])
  );

  const soldLotsByFranchise = new Map<
    string,
    { playerId: string; name: string; price: number; isOverseas: boolean }[]
  >();

  let mostExpensiveSignee: DerivedAuctionResultsSummary['records']['mostExpensiveSignee'] =
    null;
  let highestOverseasPurchase: DerivedAuctionResultsSummary['records']['highestOverseasPurchase'] =
    null;
  let totalSoldPlayers = 0;
  let totalSpentLakhs = 0;

  for (const sp of session.players) {
    if (
      sp.status !== 'sold' ||
      !sp.winningFranchiseId ||
      sp.finalSellingPrice === null
    ) {
      continue;
    }
    const price = sp.finalSellingPrice;
    const franchiseName =
      franchiseNameById.get(sp.winningFranchiseId) ?? sp.winningFranchiseId;
    totalSoldPlayers += 1;
    totalSpentLakhs += croresToLakhs(price);

    const list = soldLotsByFranchise.get(sp.winningFranchiseId) ?? [];
    list.push({
      playerId: sp.playerId,
      name: sp.fullName,
      price,
      isOverseas: sp.isOverseas,
    });
    soldLotsByFranchise.set(sp.winningFranchiseId, list);

    if (!mostExpensiveSignee || price > mostExpensiveSignee.amount) {
      mostExpensiveSignee = {
        playerName: sp.fullName,
        franchiseName,
        amount: price,
      };
    }
    if (
      sp.isOverseas &&
      (!highestOverseasPurchase || price > highestOverseasPurchase.amount)
    ) {
      highestOverseasPurchase = {
        playerName: sp.fullName,
        franchiseName,
        amount: price,
      };
    }
  }

  const standings: DerivedFranchiseStanding[] = session.franchises
    .map((f) => {
      const lots = [...(soldLotsByFranchise.get(f.franchiseId) ?? [])].sort(
        (a, b) => b.price - a.price || a.name.localeCompare(b.name)
      );
      const spent =
        typeof f.spentInr === 'number' && f.spentInr > 0
          ? inrToCrores(f.spentInr)
          : roundCrores(lots.reduce((sum, item) => sum + item.price, 0));
      const remainingPurse =
        typeof f.remainingPurseInr === 'number'
          ? inrToCrores(f.remainingPurseInr)
          : roundCrores(f.remainingPurse);
      const overseasFilled = lots.filter((item) => item.isOverseas).length;
      return {
        franchiseId: f.franchiseId,
        name: f.name,
        shortName: f.shortName,
        managerName: f.managerName,
        primaryColor: f.primaryColor,
        secondaryColor: f.secondaryColor,
        textColor: f.textColor,
        isAi: f.isAi,
        spent,
        remainingPurse,
        playersPurchased: lots.length,
        totalSlots: session.maxSquadSize,
        overseasFilled,
        maxOverseas: MAX_OVERSEAS_PLAYERS,
        topSignings: lots.slice(0, 3).map(({ playerId, name, price }) => ({
          playerId,
          name,
          price,
        })),
      };
    })
    .sort(
      (a, b) =>
        b.playersPurchased - a.playersPurchased ||
        b.spent - a.spent ||
        b.remainingPurse - a.remainingPurse ||
        a.name.localeCompare(b.name)
    );

  const mostPlayersLeader =
    totalSoldPlayers > 0 && standings.length > 0 ? standings[0] : null;
  const biggestPurseLeader =
    standings.length > 0
      ? standings.reduce((best, cur) =>
          cur.remainingPurse > best.remainingPurse ? cur : best
        )
      : null;

  // Deduplicate unsold pool across setOUnSoldLog and unsold session lots
  const unsoldById = new Map<string, DerivedUnsoldPlayer>();
  for (const entry of session.setOUnSoldLog ?? []) {
    unsoldById.set(entry.playerId, {
      playerId: entry.playerId,
      name: entry.playerName,
      role: toPlayerRole(entry.primaryRole),
      nationality: entry.nationality,
      isOverseas: entry.nationality.trim().toLowerCase() !== 'india',
      basePrice: entry.basePrice,
      setCode: entry.originalSet,
      cappedStatus: entry.playerStatus,
    });
  }
  for (const sp of session.players) {
    if (sp.status !== 'unsold') continue;
    if (!unsoldById.has(sp.playerId)) {
      unsoldById.set(sp.playerId, {
        playerId: sp.playerId,
        name: sp.fullName,
        role: mapDbRoleToUiRole(sp.primaryRole),
        nationality: sp.nationality,
        isOverseas: sp.isOverseas,
        basePrice: sp.basePrice,
        setCode: sp.setCode,
        cappedStatus: sp.cappedStatus,
      });
    } else {
      // Prefer authoritative isOverseas flag from session player row
      const existing = unsoldById.get(sp.playerId)!;
      unsoldById.set(sp.playerId, {
        ...existing,
        isOverseas: sp.isOverseas,
        nationality: sp.nationality,
      });
    }
  }

  return {
    standings,
    records: {
      mostExpensiveSignee,
      highestOverseasPurchase,
      mostPlayersAcquired: mostPlayersLeader
        ? {
            franchiseName: mostPlayersLeader.name,
            count: mostPlayersLeader.playersPurchased,
            spent: mostPlayersLeader.spent,
          }
        : null,
      biggestRemainingPurse: biggestPurseLeader
        ? {
            franchiseName: biggestPurseLeader.name,
            amount: biggestPurseLeader.remainingPurse,
          }
        : null,
    },
    unsoldPool: Array.from(unsoldById.values()),
    totalSoldPlayers,
    totalSpent: lakhsToCrores(totalSpentLakhs),
    totalPlayers: session.totalPlayers,
  };
}

export function deriveFranchiseSquadSummary(
  session: PublicAuctionSessionSnapshot,
  requestedFranchiseId?: string | null
): DerivedFranchiseSquadSummary | null {
  if (session.franchises.length === 0) {
    return null;
  }

  const normalizedReq = requestedFranchiseId?.trim().toLowerCase() ?? null;
  const selected =
    (normalizedReq
      ? session.franchises.find(
          (f) => f.franchiseId.toLowerCase() === normalizedReq
        )
      : undefined) ??
    (session.humanFranchiseId
      ? session.franchises.find(
          (f) => f.franchiseId === session.humanFranchiseId
        )
      : undefined) ??
    session.franchises[0];

  const squadPlayers: DerivedSquadPlayer[] = session.players
    .filter(
      (sp) =>
        sp.status === 'sold' && sp.winningFranchiseId === selected.franchiseId
    )
    .map((sp) => ({
      ...mapSessionPlayerToUiPlayer(sp),
      boughtFor: sp.finalSellingPrice ?? sp.basePrice,
    }))
    .sort((a, b) => b.boughtFor - a.boughtFor || a.name.localeCompare(b.name));

  const totalSpent =
    typeof selected.spentInr === 'number' && selected.spentInr > 0
      ? inrToCrores(selected.spentInr)
      : roundCrores(squadPlayers.reduce((sum, p) => sum + p.boughtFor, 0));
  const remainingPurse =
    typeof selected.remainingPurseInr === 'number'
      ? inrToCrores(selected.remainingPurseInr)
      : roundCrores(selected.remainingPurse);
  const totalSlots = session.maxSquadSize;
  const remainingSlots = Math.max(0, totalSlots - squadPlayers.length);
  const overseasCount = squadPlayers.filter((p) => p.isOverseas).length;
  const avgRemainingPerSlot =
    remainingSlots > 0 ? roundCrores(remainingPurse / remainingSlots) : 0;

  return {
    franchise: {
      franchiseId: selected.franchiseId,
      name: selected.name,
      shortName: selected.shortName,
      city: selected.city,
      motto: selected.motto,
      homeGround: selected.homeGround,
      managerName: selected.managerName,
      primaryColor: selected.primaryColor,
      secondaryColor: selected.secondaryColor,
      textColor: selected.textColor,
      isAi: selected.isAi,
      totalSlots,
      maxOverseas: MAX_OVERSEAS_PLAYERS,
    },
    squadPlayers,
    totalSpent,
    remainingPurse,
    remainingSlots,
    overseasCount,
    avgRemainingPerSlot,
  };
}
