import type {
  FranchiseSessionStrategy,
  PlayerAuctionTier,
  PlayerCategoryRole,
  SessionAiStrategyState,
} from '@/db/schema';
import { FRANCHISE_PERSONALITY_HINTS } from '@/lib/ai/franchise-hints';

export interface StrategyCandidatePlayer {
  playerId: string;
  fullName: string;
  primaryRole: PlayerCategoryRole;
  isOverseas: boolean;
  basePriceCrores: number;
  auctionTier?: PlayerAuctionTier;
  playerRating?: number;
}

function hashStringToSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1;
}

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Generates per-session dynamic AI franchise strategies, including 1-2 signature
 * marquee targets, secondary watchlist targets, bounded personality perturbations,
 * entry pacing bias, and multi-team rivalries.
 *
 * Results are stored in `auction_sessions.ai_strategy_state` so serverless `/ai-tick`
 * requests across instances remain cohesive while varying unpredictably across sessions.
 */
export function generateSessionAiStrategyState(params: {
  sessionSeedKey: string;
  seed?: number;
  franchiseIds: string[];
  players: StrategyCandidatePlayer[];
}): SessionAiStrategyState {
  const numericSeed =
    typeof params.seed === 'number' && Number.isFinite(params.seed)
      ? Math.abs(Math.floor(params.seed)) || 1
      : hashStringToSeed(params.sessionSeedKey);
  const rand = createMulberry32(numericSeed);

  const marqueePool = params.players.filter(
    (p) => p.auctionTier === 'MARQUEE' || (p.playerRating ?? 0) >= 88
  );
  const elitePool =
    marqueePool.length >= 4
      ? marqueePool
      : [...params.players]
          .sort((a, b) => (b.playerRating ?? b.basePriceCrores * 40) - (a.playerRating ?? a.basePriceCrores * 40))
          .slice(0, Math.min(20, params.players.length));

  const targetAssignmentCount = new Map<string, number>();
  const franchiseStrategies: Record<string, FranchiseSessionStrategy> = {};
  const ownersByTarget = new Map<string, string[]>();

  for (const rawId of params.franchiseIds) {
    const franchiseId = rawId.toLowerCase();
    const hints = FRANCHISE_PERSONALITY_HINTS[franchiseId] ?? {
      preferredRoles: ['All-rounder', 'Bowler'] as PlayerCategoryRole[],
      signatureCandidateNames: [],
      basePatience: 0.45,
      preferIndianCore: true,
    };

    const candidateSet = new Set(hints.signatureCandidateNames.map(normalizeName));

    const scoredCandidates = elitePool.map((player) => {
      const nName = normalizeName(player.fullName);
      let affinity = (player.playerRating ?? 82) * 0.45;
      if (candidateSet.has(nName)) {
        affinity += 24;
      }
      if (hints.preferredRoles.includes(player.primaryRole)) {
        affinity += 10;
      }
      if (hints.preferIndianCore && !player.isOverseas) {
        affinity += 6;
      }
      // Spread assignments slightly so every session creates fresh multi-team battles
      const alreadyTargeted = targetAssignmentCount.get(player.playerId) ?? 0;
      affinity -= alreadyTargeted * 7.5;
      // Bounded random session flavor
      affinity += (rand() - 0.5) * 28;
      return { player, affinity };
    });

    scoredCandidates.sort((a, b) => b.affinity - a.affinity);

    const signatureCount = elitePool.length >= 6 ? (rand() > 0.35 ? 2 : 1) : 1;
    const signatureTargetIds = scoredCandidates
      .slice(0, signatureCount)
      .map((item) => item.player.playerId);

    const secondaryTargetIds = scoredCandidates
      .slice(signatureCount, signatureCount + 3)
      .map((item) => item.player.playerId);

    for (const pid of signatureTargetIds) {
      targetAssignmentCount.set(pid, (targetAssignmentCount.get(pid) ?? 0) + 1);
      const owners = ownersByTarget.get(pid) ?? [];
      owners.push(franchiseId);
      ownersByTarget.set(pid, owners);
    }

    const basePatience = hints.basePatience;
    const patienceBias = Math.max(
      0.08,
      Math.min(0.92, Number((basePatience + (rand() - 0.5) * 0.24).toFixed(3)))
    );
    const aggressionDelta = Number(((rand() - 0.48) * 0.22).toFixed(3));
    const valuationVariance = Number((0.91 + rand() * 0.2).toFixed(3)); // 0.91 .. 1.11

    franchiseStrategies[franchiseId] = {
      franchiseId,
      signatureTargetIds,
      secondaryTargetIds,
      aggressionDelta,
      patienceBias,
      valuationVariance,
      rivalFranchiseIds: [],
    };
  }

  // Derive natural rivalries from overlapping signature/secondary targets + random foil
  const allFranchiseKeys = Object.keys(franchiseStrategies);
  for (const franchiseId of allFranchiseKeys) {
    const strategy = franchiseStrategies[franchiseId];
    const rivalSet = new Set<string>();

    for (const pid of [...strategy.signatureTargetIds, ...strategy.secondaryTargetIds]) {
      const interested = ownersByTarget.get(pid) ?? [];
      for (const other of interested) {
        if (other !== franchiseId && rivalSet.size < 3) {
          rivalSet.add(other);
        }
      }
    }

    // Always ensure at least 1 active rival team in multi-team sessions
    if (rivalSet.size === 0 && allFranchiseKeys.length > 1) {
      const others = allFranchiseKeys.filter((id) => id !== franchiseId);
      const pick = others[Math.floor(rand() * others.length)];
      if (pick) rivalSet.add(pick);
    }

    strategy.rivalFranchiseIds = [...rivalSet];
  }

  return {
    version: 1,
    seed: numericSeed,
    franchises: franchiseStrategies,
  };
}

/**
 * Deterministic fallback for existing sessions that were initialized before
 * `ai_strategy_state` existed.
 */
export function resolveSessionStrategyForFranchise(params: {
  sessionId: string;
  aiStrategyState?: SessionAiStrategyState | null;
  franchiseId: string;
}): FranchiseSessionStrategy | null {
  const normalized = params.franchiseId.toLowerCase();
  if (params.aiStrategyState?.franchises?.[normalized]) {
    return params.aiStrategyState.franchises[normalized];
  }
  const seed = hashStringToSeed(`${params.sessionId}:${normalized}`);
  const rand = createMulberry32(seed);
  return {
    franchiseId: normalized,
    signatureTargetIds: [],
    secondaryTargetIds: [],
    aggressionDelta: Number(((rand() - 0.5) * 0.16).toFixed(3)),
    patienceBias: Number((0.25 + rand() * 0.5).toFixed(3)),
    valuationVariance: Number((0.93 + rand() * 0.16).toFixed(3)),
    rivalFranchiseIds: [],
  };
}
