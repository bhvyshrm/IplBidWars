import {
  croresToLakhs,
  getSetMeta,
  isMarqueeSetCode,
} from '@/lib/auction-rules';
import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';
import type { Player } from '@/lib/types';

export interface PoolBriefingStats {
  totalPlayers: number;
  batters: number;
  bowlers: number;
  paceBowlers: number;
  spinners: number;
  allRounders: number;
  wicketkeepers: number;
  overseasPlayers: number;
  indianPlayers: number;
  marqueePlayers: number;
  price2Cr: number;
  price1Cr: number;
  price50L: number;
}

export interface PoolBriefingData {
  poolType: 'marquee' | 'set' | 'reauction';
  poolCode: string;
  title: string;
  badgeLabel: string;
  description: string;
  players: Player[];
  stats: PoolBriefingStats;
}

const SET_DESCRIPTIONS: Record<string, string> = {
  MQ: 'Hand-picked IPL superstars and match-winners entering the opening spotlight block at the start of the auction.',
  A: 'Top-order anchors, explosive powerplay openers, and proven domestic finishers from India.',
  B: 'International stroke-makers and T20 specialists bringing overseas firepower to the top and middle order.',
  C: 'Indian express pacers, swing specialists, and death-over executioners ready to spearhead attacks.',
  D: 'World-class overseas fast bowlers capable of cracking open powerplays and closing tight chases.',
  E: 'High-impact Indian two-way players who balance batting depth with crucial middle-over bowling.',
  F: 'Premier international all-rounders prized for multi-phase utility and match-turning flexibility.',
  G: 'Agile Indian glove-men and dynamic strikers offering leadership and lower-middle acceleration.',
  H: 'International wicketkeeper-batters combining clean keeping with explosive scoring rates.',
  I: 'Cunning Indian finger and wrist spinners built to control middle overs on turning tracks.',
  J: 'Elite overseas mystery and leg-spinners able to strike in any phase of the innings.',
  K: 'Promising uncapped and India-A batters hungry for their breakthrough IPL campaign.',
  L: 'Emerging Indian quick bowlers with raw pace, yorkers, and high upside at value base prices.',
  M: 'Developing domestic spinners bringing economical spells and wicket-taking variations.',
  N: 'Versatile emerging Indian all-rounders offering vital squad depth and budget efficiency.',
  P: 'Young domestic wicketkeepers ready to step up as fearless batters and backup gloves.',
  REAUCTION: 'Unsold talent returning to the gavel for a second chance to earn a franchise bid.',
};

/**
 * Extracts up to 3 concise broadcast highlight tags for a player card.
 */
export function buildPlayerHighlights(player: Player): string[] {
  const highlights: string[] = [];
  const stats = player.stats;

  if (stats) {
    if (
      (player.role === 'Batter' ||
        player.role === 'Wicketkeeper' ||
        player.role === 'All-Rounder') &&
      typeof stats.runs === 'number' &&
      stats.runs > 0
    ) {
      const srText =
        typeof stats.strikeRate === 'number' && stats.strikeRate > 0
          ? ` • SR ${stats.strikeRate.toFixed(1)}`
          : '';
      highlights.push(`${stats.runs.toLocaleString('en-IN')} Runs${srText}`);
    }

    if (
      (player.role === 'Bowler' ||
        player.role === 'Spinner' ||
        player.role === 'All-Rounder') &&
      typeof stats.wickets === 'number' &&
      stats.wickets > 0
    ) {
      const econText =
        typeof stats.economy === 'number' && stats.economy > 0
          ? ` • Econ ${stats.economy.toFixed(2)}`
          : '';
      highlights.push(`${stats.wickets} Wkts${econText}`);
    }

    if (typeof stats.matches === 'number' && stats.matches > 0 && highlights.length < 2) {
      highlights.push(`${stats.matches} Matches`);
    }
  }

  if (player.bowlingStyle && player.bowlingStyle !== 'None' && highlights.length < 2) {
    highlights.push(player.bowlingStyle);
  } else if (player.battingStyle && highlights.length < 2) {
    highlights.push(player.battingStyle);
  }

  if (player.previousFranchise && highlights.length < 3) {
    highlights.push(`Ex-${player.previousFranchise}`);
  } else if (typeof player.playerRating === 'number' && player.playerRating >= 78 && highlights.length < 3) {
    highlights.push(`OVR ${player.playerRating}`);
  } else if (player.cappedStatus && highlights.length < 3) {
    highlights.push(player.cappedStatus);
  }

  return highlights.slice(0, 3);
}

/**
 * Computes exact, duplicate-free pool briefing players and role/tier statistics
 * from the authoritative auction snapshot (never including already-auctioned players).
 */
export function buildPoolBriefingData(
  auction: AuctionStateSnapshot,
  catalogPlayers: Player[]
): PoolBriefingData {
  const poolType: 'marquee' | 'set' | 'reauction' =
    auction.introPoolType ??
    (auction.currentSetCode && isMarqueeSetCode(auction.currentSetCode)
      ? 'marquee'
      : 'set');

  const rawCode = (
    auction.introPoolCode ??
    auction.currentSetCode ??
    'A'
  )
    .trim()
    .toUpperCase();
  const poolCode = poolType === 'reauction' ? 'REAUCTION' : rawCode;

  const statusById = new Map(auction.players.map((ps) => [ps.id, ps.status]));
  const seenIds = new Set<string>();
  const poolPlayers: Player[] = [];

  if (poolType === 'reauction') {
    const activePlayer =
      catalogPlayers.find((p) => p.id === auction.currentPlayerId) ??
      catalogPlayers[auction.currentPlayerIndex];
    if (activePlayer && !seenIds.has(activePlayer.id)) {
      const lotStatus = statusById.get(activePlayer.id) ?? activePlayer.status;
      if (lotStatus === 'IN_AUCTION' || lotStatus === 'UNSOLD') {
        seenIds.add(activePlayer.id);
        poolPlayers.push(activePlayer);
      }
    }
  } else {
    for (const p of catalogPlayers) {
      if (seenIds.has(p.id)) continue;
      const lotStatus = statusById.get(p.id) ?? p.status;
      // Exclude already-auctioned (SOLD or UNSOLD) players strictly
      if (lotStatus !== 'UPCOMING' && lotStatus !== 'IN_AUCTION') {
        continue;
      }
      const matchesPool =
        poolType === 'marquee' || isMarqueeSetCode(poolCode)
          ? p.auctionTier === 'MARQUEE'
          : (p.setCode ?? '').trim().toUpperCase() === poolCode;
      if (matchesPool) {
        seenIds.add(p.id);
        poolPlayers.push(p);
      }
    }
  }

  const stats: PoolBriefingStats = {
    totalPlayers: poolPlayers.length,
    batters: 0,
    bowlers: 0,
    paceBowlers: 0,
    spinners: 0,
    allRounders: 0,
    wicketkeepers: 0,
    overseasPlayers: 0,
    indianPlayers: 0,
    marqueePlayers: 0,
    price2Cr: 0,
    price1Cr: 0,
    price50L: 0,
  };

  for (const p of poolPlayers) {
    if (p.role === 'Batter') stats.batters += 1;
    else if (p.role === 'Bowler') {
      stats.bowlers += 1;
      stats.paceBowlers += 1;
    } else if (p.role === 'Spinner') {
      stats.bowlers += 1;
      stats.spinners += 1;
    } else if (p.role === 'All-Rounder') stats.allRounders += 1;
    else if (p.role === 'Wicketkeeper') stats.wicketkeepers += 1;

    if (p.isOverseas) stats.overseasPlayers += 1;
    else stats.indianPlayers += 1;

    if (p.auctionTier === 'MARQUEE') stats.marqueePlayers += 1;

    const lakhs = croresToLakhs(p.basePrice);
    if (lakhs >= 200) stats.price2Cr += 1;
    else if (lakhs >= 100) stats.price1Cr += 1;
    else stats.price50L += 1;
  }

  const setMeta = poolType === 'reauction' ? undefined : getSetMeta(poolCode);
  const title =
    poolType === 'reauction'
      ? 'Unsold Player Re-Auction'
      : poolType === 'marquee' || isMarqueeSetCode(poolCode)
      ? 'Marquee Opening Round'
      : setMeta?.name ?? `Set ${poolCode}`;

  const badgeLabel =
    poolType === 'reauction'
      ? 'RE-AUCTION'
      : poolType === 'marquee' || isMarqueeSetCode(poolCode)
      ? 'MARQUEE'
      : `SET ${poolCode}`;

  const description =
    SET_DESCRIPTIONS[poolCode] ??
    `Official ${setMeta?.category ?? `Set ${poolCode}`} auction pool featuring ${poolPlayers.length} remaining players.`;

  return {
    poolType,
    poolCode,
    title,
    badgeLabel,
    description,
    players: poolPlayers,
    stats,
  };
}
