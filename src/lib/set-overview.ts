import type {
  PlayerAuctionTier,
  PlayerCategoryRole,
  VerifiedPlayerStats,
} from '@/db/schema';
import {
  croresToLakhs,
  getAdjacentSetCodes,
  getSetMeta,
  MAIN_SET_CODES,
  type SetNavigationLinks,
} from '@/lib/auction-rules';
import { generateDeterministicAvatarConfig, type CartoonAvatarConfig } from '@/lib/avatar-system';
import type { SetOUnsoldEntry } from '@/lib/realtime/auction-types';
import type { Player, PlayerRole } from '@/lib/types';

export type SetAuctionStatus = 'Upcoming' | 'In Progress' | 'Completed';

export type SetSortOption =
  | 'catalog'
  | 'price_desc'
  | 'price_asc'
  | 'name_asc'
  | 'status';

export type SetStatusFilterOption =
  | 'ALL'
  | 'UPCOMING'
  | 'IN_AUCTION'
  | 'SOLD'
  | 'UNSOLD';

export interface SetPlayerFilterOptions {
  search?: string;
  role?: string;
  nationality?: string;
  priceTier?: string;
  status?: SetStatusFilterOption;
  sortOption?: SetSortOption;
}

export interface SetBasePriceDistribution {
  price2Cr: number;
  price1Cr: number;
  price50L: number;
}

export interface SetOverviewPlayer {
  id: string;
  playerCode: string | null;
  name: string;
  setCode: string;
  setCategory: string;
  playerTier: string;
  role: PlayerRole;
  nationality: string;
  isOverseas: boolean;
  battingStyle: string;
  bowlingStyle: string | null;
  cappedStatus: string;
  isCapped: boolean;
  basePrice: number;
  basePriceInr: number;
  priceTier: string;
  pricingReason: string;
  avatarId: string;
  avatarConfig: CartoonAvatarConfig | null;
  previousFranchise?: string | null;
  stats?: VerifiedPlayerStats | null;
  auctionTier?: PlayerAuctionTier;
  playerRating?: number;
  expectedAuctionValue?: number;
  status: Player['status'];
  soldPrice?: number;
  soldToFranchiseId?: string;
  accentColor?: string;
  sequenceNumber?: number;
}

export interface SetOverviewSummary {
  code: string;
  name: string;
  category: string;
  playerTier: string;
  primaryRole: string;
  order: number;
  totalPlayers: number;
  pendingPlayers: number;
  soldPlayers: number;
  unsoldPlayers: number;
  status: SetAuctionStatus;
  basePriceDistribution: SetBasePriceDistribution;
  previewPlayers: SetOverviewPlayer[];
  isCurrentSet: boolean;
}

export interface SetOEntryWithAvatar extends SetOUnsoldEntry {
  avatarConfig: CartoonAvatarConfig | null;
  cappedStatus: string;
  isOverseas: boolean;
}

export interface SetOUnsoldSummary {
  code: 'O';
  name: 'Set O — Unsold Players';
  category: 'Unsold Players';
  playerTier: 'Dynamic';
  totalUnsold: number;
  entries: SetOEntryWithAvatar[];
}

export interface SetOverviewCatalogPayload {
  sets: SetOverviewSummary[];
  setO: SetOUnsoldSummary;
  currentSetCode: string | null;
  roomStatus: string | null;
  totalCatalogPlayers: number;
}

export interface SetDetailPayload {
  set: SetOverviewSummary;
  players: SetOverviewPlayer[];
  navigation: SetNavigationLinks;
  setO?: SetOUnsoldSummary;
  currentSetCode: string | null;
  roomStatus: string | null;
}

export function mapRoleToSetUi(role: PlayerCategoryRole | PlayerRole): PlayerRole {
  return role === 'All-rounder' ? 'All-Rounder' : (role as PlayerRole);
}

export function getAccentColorForSetRole(role: string): string {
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

/**
 * Sorts players strictly in official catalog order (playerCode numeric-aware ascending, then name).
 */
export function compareCatalogOrder(
  a: Pick<SetOverviewPlayer, 'playerCode' | 'name' | 'id'>,
  b: Pick<SetOverviewPlayer, 'playerCode' | 'name' | 'id'>
): number {
  const codeA = a.playerCode ?? '';
  const codeB = b.playerCode ?? '';
  if (codeA && codeB) {
    const diff = codeA.localeCompare(codeB, undefined, { numeric: true });
    if (diff !== 0) return diff;
  } else if (codeA || codeB) {
    return codeA ? -1 : 1;
  }
  const nameDiff = a.name.localeCompare(b.name);
  if (nameDiff !== 0) return nameDiff;
  return a.id.localeCompare(b.id);
}

export function sortSetPlayers(
  players: SetOverviewPlayer[],
  sortOption: SetSortOption = 'catalog'
): SetOverviewPlayer[] {
  const list = [...players];
  switch (sortOption) {
    case 'price_desc':
      return list.sort(
        (a, b) => b.basePrice - a.basePrice || compareCatalogOrder(a, b)
      );
    case 'price_asc':
      return list.sort(
        (a, b) => a.basePrice - b.basePrice || compareCatalogOrder(a, b)
      );
    case 'name_asc':
      return list.sort(
        (a, b) => a.name.localeCompare(b.name) || compareCatalogOrder(a, b)
      );
    case 'status': {
      const rank: Record<Player['status'], number> = {
        IN_AUCTION: 0,
        UPCOMING: 1,
        SOLD: 2,
        UNSOLD: 3,
      };
      return list.sort(
        (a, b) => rank[a.status] - rank[b.status] || compareCatalogOrder(a, b)
      );
    }
    case 'catalog':
    default:
      return list.sort(compareCatalogOrder);
  }
}

/**
 * Pure read-only search, filter, and sort helper for the "Players in This Set" overview.
 * Never mutates the input player list or auction data, and preserves sold/unsold players unless filtered out.
 */
export function filterSetPlayers(
  players: readonly SetOverviewPlayer[],
  options: SetPlayerFilterOptions = {}
): SetOverviewPlayer[] {
  const {
    search = '',
    role = 'ALL',
    nationality = 'ALL',
    priceTier = 'ALL',
    status = 'ALL',
    sortOption = 'catalog',
  } = options;

  const q = search.trim().toLowerCase();

  const filtered = players.filter((p) => {
    if (status !== 'ALL' && p.status !== status) {
      return false;
    }
    if (role !== 'ALL' && p.role !== role) {
      return false;
    }
    if (nationality !== 'ALL') {
      if (nationality === 'OVERSEAS') {
        if (!p.isOverseas) return false;
      } else if (p.nationality !== nationality) {
        return false;
      }
    }
    if (priceTier !== 'ALL' && p.priceTier !== priceTier) {
      return false;
    }
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.playerCode ?? '').toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      p.role.toLowerCase().includes(q) ||
      p.nationality.toLowerCase().includes(q)
    );
  });

  return sortSetPlayers(filtered, sortOption);
}

export function toSetOverviewPlayer(
  p: Player,
  overrideState?: {
    status: Player['status'];
    soldPrice?: number;
    soldToFranchiseId?: string;
  }
): SetOverviewPlayer {
  const avatarConfig =
    p.avatarConfig ??
    generateDeterministicAvatarConfig({
      playerCode: p.playerCode ?? null,
      fullName: p.name,
      primaryRole: p.role,
      playerTier: p.playerTier ?? null,
      isOverseas: p.isOverseas,
      cappedStatus: p.cappedStatus ?? null,
    });

  return {
    id: p.id,
    playerCode: p.playerCode ?? null,
    name: p.name,
    setCode: (p.setCode ?? 'A').toUpperCase(),
    setCategory: p.setCategory ?? getSetMeta(p.setCode ?? 'A')?.category ?? 'Indian Batters',
    playerTier: p.playerTier ?? getSetMeta(p.setCode ?? 'A')?.playerTier ?? 'Indian',
    role: p.role,
    nationality: p.nationality,
    isOverseas: p.isOverseas,
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle ?? null,
    cappedStatus: p.cappedStatus ?? 'Capped',
    isCapped: p.isCapped ?? p.cappedStatus !== 'Uncapped',
    basePrice: p.basePrice,
    basePriceInr: p.basePriceInr ?? croresToLakhs(p.basePrice) * 100_000,
    priceTier: p.priceTier ?? 'Established',
    pricingReason: p.pricingReason ?? '',
    avatarId: p.avatarId || avatarConfig.avatarId,
    avatarConfig,
    previousFranchise: p.previousFranchise ?? null,
    stats: p.stats ?? null,
    auctionTier: p.auctionTier,
    playerRating: p.playerRating,
    expectedAuctionValue: p.expectedAuctionValue,
    status: overrideState?.status ?? p.status,
    soldPrice: overrideState?.soldPrice ?? p.soldPrice,
    soldToFranchiseId: overrideState?.soldToFranchiseId ?? p.soldToFranchiseId,
    accentColor: p.accentColor ?? getAccentColorForSetRole(p.role),
  };
}

export function buildSetOverviewsFromPlayers(
  allPlayers: SetOverviewPlayer[],
  options?: {
    currentPlayerId?: string | null;
    setOUnSoldLog?: SetOUnsoldEntry[];
    roomStatus?: string | null;
  }
): {
  sets: SetOverviewSummary[];
  playersBySet: Record<string, SetOverviewPlayer[]>;
  setO: SetOUnsoldSummary;
  currentSetCode: string | null;
} {
  const playersBySet: Record<string, SetOverviewPlayer[]> = {};
  for (const code of MAIN_SET_CODES) {
    playersBySet[code] = [];
  }

  let currentSetCode: string | null = null;
  const playerById = new Map<string, SetOverviewPlayer>();

  for (const player of allPlayers) {
    playerById.set(player.id, player);
    const code = (player.setCode || '').toUpperCase();
    if (code === options?.currentPlayerId || player.id === options?.currentPlayerId) {
      currentSetCode = code;
    }
    if (player.status === 'IN_AUCTION' && !currentSetCode) {
      currentSetCode = code;
    }
    if (playersBySet[code]) {
      playersBySet[code].push(player);
    }
  }

  const sets: SetOverviewSummary[] = MAIN_SET_CODES.map((code) => {
    const meta = getSetMeta(code)!;
    const setPlayers = sortSetPlayers(playersBySet[code] ?? [], 'catalog');
    playersBySet[code] = setPlayers;

    let soldPlayers = 0;
    let unsoldPlayers = 0;
    let pendingPlayers = 0;
    let hasActive = false;
    const dist: SetBasePriceDistribution = {
      price2Cr: 0,
      price1Cr: 0,
      price50L: 0,
    };

    for (const p of setPlayers) {
      if (p.status === 'SOLD') soldPlayers++;
      else if (p.status === 'UNSOLD') unsoldPlayers++;
      else {
        pendingPlayers++;
        if (p.status === 'IN_AUCTION') hasActive = true;
      }

      const lakhs = croresToLakhs(p.basePrice);
      if (lakhs >= 200) dist.price2Cr++;
      else if (lakhs >= 100) dist.price1Cr++;
      else dist.price50L++;
    }

    const totalPlayers = setPlayers.length;
    let status: SetAuctionStatus = 'Upcoming';
    if (totalPlayers > 0 && soldPlayers + unsoldPlayers === totalPlayers) {
      status = 'Completed';
    } else if (soldPlayers + unsoldPlayers > 0 || hasActive) {
      status = 'In Progress';
    }

    return {
      code: meta.code,
      name: meta.name,
      category: meta.category,
      playerTier: meta.playerTier,
      primaryRole: meta.primaryRole,
      order: meta.order,
      totalPlayers,
      pendingPlayers,
      soldPlayers,
      unsoldPlayers,
      status,
      basePriceDistribution: dist,
      previewPlayers: setPlayers.slice(0, 5),
      isCurrentSet: currentSetCode === code,
    };
  });

  const setOEntries: SetOEntryWithAvatar[] = (options?.setOUnSoldLog ?? []).map((entry) => {
    const matched = playerById.get(entry.playerId);
    const fallbackAvatar = generateDeterministicAvatarConfig({
      playerCode: entry.playerCode,
      fullName: entry.playerName,
      primaryRole: entry.primaryRole,
      playerTier: matched?.playerTier ?? null,
      isOverseas: matched?.isOverseas ?? entry.nationality !== 'Indian',
      cappedStatus: entry.playerStatus,
    });
    return {
      ...entry,
      avatarConfig: matched?.avatarConfig ?? fallbackAvatar,
      cappedStatus: entry.playerStatus,
      isOverseas: matched?.isOverseas ?? entry.nationality !== 'Indian',
    };
  });

  return {
    sets,
    playersBySet,
    setO: {
      code: 'O',
      name: 'Set O — Unsold Players',
      category: 'Unsold Players',
      playerTier: 'Dynamic',
      totalUnsold: setOEntries.length,
      entries: setOEntries,
    },
    currentSetCode,
  };
}

export function getSetNavigation(setCode: string): SetNavigationLinks {
  return getAdjacentSetCodes(setCode);
}
