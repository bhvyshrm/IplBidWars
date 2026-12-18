import { and, asc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import { runDbOperation } from '@/db';
import {
  auctionSessions,
  players,
  rooms,
  unsoldPlayersLog,
  type PlayerAuctionTier,
  type PlayerCategoryRole,
  type PlayerRow,
  type VerifiedPlayerStats,
} from '@/db/schema';
import { resolvePlayerValuationMetadata } from '@/lib/player-valuations';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import {
  compareSequentialPlayerOrder,
  getBasePriceInr,
  getPriceTierFromBasePrice,
  getSetMeta,
} from '@/lib/auction-rules';
import {
  generateDeterministicAvatarConfig,
  type CartoonAvatarConfig,
} from '@/lib/avatar-system';
import { RoomServiceError } from '@/lib/services/room-service';
import {
  cleanPlayerText,
  isOverseasNationality,
  normalizePlayerName,
  type CreatePlayerInput,
  type PlayerFilterInput,
  type UpdatePlayerInput,
} from '@/lib/validation/players';

export interface PublicPlayerRecord {
  id: string;
  playerCode: string | null;
  fullName: string;
  setCode: string;
  setCategory: string;
  playerTier: string;
  nationality: string;
  isOverseas: boolean;
  age: number | null;
  primaryRole: PlayerCategoryRole;
  battingStyle: string;
  bowlingStyle: string | null;
  cappedStatus: string;
  isCapped: boolean;
  basePrice: number;
  basePriceInr: number;
  priceTier: string;
  pricingReason: string;
  auctionStatus: string;
  avatarId: string;
  avatarConfig: CartoonAvatarConfig | null;
  previousFranchise: string | null;
  profileImageUrl: string | null;
  stats: VerifiedPlayerStats | null;
  auctionTier: PlayerAuctionTier;
  playerRating: number;
  reputationScore: number;
  expectedAuctionValue: number;
  minimumCompetitiveValue: number;
  maximumCompetitiveValue: number;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export function serializePlayerRecord(row: PlayerRow): PublicPlayerRecord {
  const avatarConfig =
    row.avatarConfig ??
    generateDeterministicAvatarConfig({
      playerCode: row.playerCode,
      fullName: row.fullName,
      primaryRole: row.primaryRole,
      playerTier: row.playerTier,
      isOverseas: row.isOverseas,
      cappedStatus: row.cappedStatus,
    });

  return {
    id: row.id,
    playerCode: row.playerCode ?? null,
    fullName: row.fullName,
    setCode: row.setCode,
    setCategory: row.setCategory,
    playerTier: row.playerTier,
    nationality: row.nationality,
    isOverseas: row.isOverseas,
    age: row.age ?? null,
    primaryRole: row.primaryRole,
    battingStyle: row.battingStyle,
    bowlingStyle: row.bowlingStyle ?? null,
    cappedStatus: row.cappedStatus,
    isCapped: row.isCapped,
    basePrice: Number(row.basePrice),
    basePriceInr: row.basePriceInr,
    priceTier: row.priceTier,
    pricingReason: row.pricingReason,
    auctionStatus: row.auctionStatus,
    avatarId: row.avatarId || avatarConfig.avatarId,
    avatarConfig,
    previousFranchise: row.previousFranchise ?? null,
    profileImageUrl: row.profileImageUrl ?? null,
    stats: row.stats ?? null,
    auctionTier: row.auctionTier,
    playerRating: row.playerRating,
    reputationScore: row.reputationScore,
    expectedAuctionValue: Number(row.expectedAuctionValue),
    minimumCompetitiveValue: Number(row.minimumCompetitiveValue),
    maximumCompetitiveValue: Number(row.maximumCompetitiveValue),
    isAvailable: row.isAvailable,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function isPgUniqueViolation(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: string; cause?: { code?: string } };
  return record.code === '23505' || record.cause?.code === '23505';
}

function inferDefaultSetCode(
  isOverseas: boolean,
  role: PlayerCategoryRole
): string {
  if (role === 'Wicketkeeper') return isOverseas ? 'H' : 'G';
  if (role === 'Spinner') return isOverseas ? 'J' : 'I';
  if (role === 'Bowler') return isOverseas ? 'D' : 'C';
  if (role === 'All-rounder') return isOverseas ? 'F' : 'E';
  return isOverseas ? 'B' : 'A';
}

export async function createPlayer(
  input: CreatePlayerInput
): Promise<PublicPlayerRecord> {
  const fullName = cleanPlayerText(input.fullName);
  const normalizedName = normalizePlayerName(fullName);
  const nationality = cleanPlayerText(input.nationality);
  const isOverseas = isOverseasNationality(nationality);

  const playerCode = input.playerCode ? cleanPlayerText(input.playerCode) : null;

  return runDbOperation(async (db) => {
  const [existing] = await db
    .select({ id: players.id })
    .from(players)
    .where(eq(players.normalizedName, normalizedName));

  if (existing) {
    throw new RoomServiceError(
      'DUPLICATE_PLAYER',
      `A player named "${fullName}" already exists in the database.`,
      409
    );
  }

  if (playerCode) {
    const [codeConflict] = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.playerCode, playerCode));
    if (codeConflict) {
      throw new RoomServiceError(
        'DUPLICATE_PLAYER_CODE',
        `Player code "${playerCode}" is already assigned to another player.`,
        409
      );
    }
  }

  const setCode = input.setCode ?? inferDefaultSetCode(isOverseas, input.primaryRole);
  const setMeta = getSetMeta(setCode);
  const playerTier =
    input.playerTier ??
    (setMeta && setMeta.playerTier !== 'Dynamic'
      ? setMeta.playerTier
      : isOverseas
      ? 'Overseas'
      : 'Indian');
  const cappedStatus = input.cappedStatus ?? 'Capped';
  const avatarConfig = generateDeterministicAvatarConfig({
    playerCode: input.playerCode ?? null,
    fullName,
    primaryRole: input.primaryRole,
    playerTier,
    isOverseas,
    cappedStatus,
  });
  const valuation = resolvePlayerValuationMetadata({
    playerCode: input.playerCode ?? null,
    fullName,
    setCode,
    primaryRole: input.primaryRole,
    basePriceCrores: input.basePrice,
    isOverseas,
    isCapped: cappedStatus === 'Capped',
  });

  try {
    const [created] = await db
      .insert(players)
      .values({
        playerCode,
        fullName,
        normalizedName,
        setCode,
        setCategory: input.setCategory ?? setMeta?.category ?? 'Indian Batters',
        playerTier,
        nationality,
        isOverseas,
        age: input.age ?? null,
        primaryRole: input.primaryRole,
        battingStyle: cleanPlayerText(input.battingStyle),
        bowlingStyle: input.bowlingStyle ? cleanPlayerText(input.bowlingStyle) : null,
        cappedStatus,
        isCapped: cappedStatus === 'Capped',
        basePrice: input.basePrice.toFixed(2),
        basePriceInr: getBasePriceInr(input.basePrice),
        priceTier: input.priceTier ?? getPriceTierFromBasePrice(input.basePrice),
        pricingReason: input.pricingReason ?? '',
        auctionStatus: 'upcoming',
        avatarId: input.avatarId || avatarConfig.avatarId,
        avatarConfig,
        previousFranchise: input.previousFranchise
          ? cleanPlayerText(input.previousFranchise)
          : null,
        profileImageUrl: input.profileImageUrl ?? null,
        stats: input.stats ?? null,
        auctionTier: valuation.auctionTier,
        playerRating: valuation.playerRating,
        reputationScore: valuation.reputationScore,
        battingImpact: valuation.battingImpact,
        bowlingImpact: valuation.bowlingImpact,
        allRoundValue: valuation.allRoundValue,
        consistencyScore: valuation.consistencyScore,
        roleScarcity: valuation.roleScarcity,
        expectedAuctionValue: valuation.expectedAuctionValue.toFixed(2),
        minimumCompetitiveValue: valuation.minimumCompetitiveValue.toFixed(2),
        maximumCompetitiveValue: valuation.maximumCompetitiveValue.toFixed(2),
        isAvailable: input.isAvailable ?? true,
      })
      .returning();

    return serializePlayerRecord(created);
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      throw new RoomServiceError(
        'DUPLICATE_PLAYER',
        `A player named "${fullName}" or code already exists in the database.`,
        409
      );
    }
    throw err;
  }
  }, { operationName: 'create-player' });
}

export async function getPlayerById(
  playerId: string
): Promise<PublicPlayerRecord> {
  return runDbOperation(async (db) => {
    const [row] = await db
      .select()
      .from(players)
      .where(eq(players.id, playerId));

    if (!row) {
      throw new RoomServiceError('PLAYER_NOT_FOUND', 'Player not found.', 404);
    }
    return serializePlayerRecord(row);
  }, { operationName: 'get-player-by-id' });
}

function buildFilterWhere(filters: PlayerFilterInput): SQL | undefined {
  const conditions: SQL[] = [];

  if (filters.search && filters.search.trim().length > 0) {
    const pattern = `%${cleanPlayerText(filters.search)}%`;
    conditions.push(
      or(ilike(players.fullName, pattern), ilike(players.playerCode, pattern))!
    );
  }

  if (filters.nationality && filters.nationality.trim().length > 0) {
    const nat = cleanPlayerText(filters.nationality);
    if (nat.toLowerCase() === 'overseas') {
      conditions.push(eq(players.isOverseas, true));
    } else if (nat.toLowerCase() === 'indian' || nat.toLowerCase() === 'india') {
      conditions.push(eq(players.isOverseas, false));
    } else {
      conditions.push(ilike(players.nationality, nat));
    }
  }

  if (filters.role) {
    conditions.push(eq(players.primaryRole, filters.role));
  }

  if (filters.setCode && filters.setCode.trim().length > 0) {
    conditions.push(eq(players.setCode, filters.setCode.trim().toUpperCase()));
  }

  if (filters.cappedStatus) {
    conditions.push(eq(players.cappedStatus, filters.cappedStatus));
  }

  if (filters.priceTier) {
    conditions.push(eq(players.priceTier, filters.priceTier));
  }

  if (filters.auctionStatus) {
    conditions.push(eq(players.auctionStatus, filters.auctionStatus));
  } else if (filters.unsold) {
    conditions.push(eq(players.auctionStatus, 'unsold'));
  }

  if (filters.availableOnly) {
    conditions.push(eq(players.isAvailable, true));
  }

  return conditions.length > 0 ? and(...conditions) : undefined;
}

/**
 * Lists dynamic Set O unsold players for a specific room session with optional catalog filters and pagination.
 */
export async function listRoomUnsoldPlayers(
  roomCode: string,
  filters: Omit<PlayerFilterInput, 'roomCode' | 'setCode' | 'unsold' | 'auctionStatus'> = {}
): Promise<{ players: PublicPlayerRecord[]; total: number }> {
  const normalizedCode = normalizeRoomCode(roomCode);

  return runDbOperation(async (db) => {
  const [sessionRow] = await db
    .select({ id: auctionSessions.id })
    .from(auctionSessions)
    .innerJoin(rooms, eq(auctionSessions.roomId, rooms.id))
    .where(eq(rooms.code, normalizedCode));

  if (!sessionRow) {
    return { players: [], total: 0 };
  }

  const {
    roomCode: _omitRoom,
    setCode: _omitSet,
    unsold: _omitUnsold,
    auctionStatus: _omitStatus,
    ...catalogFilters
  } = filters as PlayerFilterInput;
  void _omitRoom;
  void _omitSet;
  void _omitUnsold;
  void _omitStatus;

  const filterWhere = buildFilterWhere(catalogFilters);
  const whereClause = filterWhere
    ? and(eq(unsoldPlayersLog.auctionSessionId, sessionRow.id), filterWhere)
    : eq(unsoldPlayersLog.auctionSessionId, sessionRow.id);

  const [countRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(unsoldPlayersLog)
    .innerJoin(players, eq(unsoldPlayersLog.playerId, players.id))
    .where(whereClause);

  const total = Number(countRow?.count ?? 0);
  if (total === 0) {
    return { players: [], total: 0 };
  }

  const baseQuery = db
    .select({ player: players })
    .from(unsoldPlayersLog)
    .innerJoin(players, eq(unsoldPlayersLog.playerId, players.id))
    .where(whereClause)
    .orderBy(asc(unsoldPlayersLog.createdAt), asc(players.playerCode));

  const rows =
    filters.limit !== undefined
      ? await baseQuery
          .limit(filters.limit)
          .offset(((filters.page ?? 1) - 1) * filters.limit)
      : await baseQuery;

  return {
    players: rows.map((r) => ({
      ...serializePlayerRecord(r.player),
      auctionStatus: 'unsold',
    })),
    total,
  };
  }, { operationName: 'list-room-unsold-players' });
}

export async function listPlayers(
  filters: PlayerFilterInput = {}
): Promise<PublicPlayerRecord[]> {
  return runDbOperation(async (db) => {
    const whereClause = buildFilterWhere(filters);

    const baseQuery = db
      .select()
      .from(players)
      .where(whereClause)
      .orderBy(asc(players.setCode), asc(players.playerCode), asc(players.fullName));

    if (filters.limit !== undefined) {
      const page = filters.page ?? 1;
      const offset = (page - 1) * filters.limit;
      const rows = await baseQuery.limit(filters.limit).offset(offset);
      return rows.map(serializePlayerRecord);
    }

    const rows = await baseQuery;
    return rows.sort(compareSequentialPlayerOrder).map(serializePlayerRecord);
  }, { operationName: 'list-players' });
}

export async function countFilteredPlayers(
  filters: PlayerFilterInput = {}
): Promise<number> {
  return runDbOperation(async (db) => {
    const whereClause = buildFilterWhere(filters);
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(players)
      .where(whereClause);

    return Number(row?.count ?? 0);
  }, { operationName: 'count-filtered-players' });
}

export async function countAvailablePlayers(): Promise<number> {
  return runDbOperation(async (db) => {
    const [row] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(players)
      .where(eq(players.isAvailable, true));

    return Number(row?.count ?? 0);
  }, { operationName: 'count-available-players' });
}

export async function updatePlayer(
  playerId: string,
  updates: UpdatePlayerInput
): Promise<PublicPlayerRecord> {
  return runDbOperation(async (db) => {
  const [existing] = await db
    .select()
    .from(players)
    .where(eq(players.id, playerId));

  if (!existing) {
    throw new RoomServiceError('PLAYER_NOT_FOUND', 'Player not found.', 404);
  }

  const nextFullName = updates.fullName
    ? cleanPlayerText(updates.fullName)
    : existing.fullName;
  const nextNormalizedName = normalizePlayerName(nextFullName);
  const nextNationality = updates.nationality
    ? cleanPlayerText(updates.nationality)
    : existing.nationality;
  const nextIsOverseas = isOverseasNationality(nextNationality);
  const nextBasePrice =
    updates.basePrice !== undefined ? updates.basePrice : Number(existing.basePrice);
  const nextRole = updates.primaryRole ?? existing.primaryRole;
  const nextCappedStatus = updates.cappedStatus ?? existing.cappedStatus;
  const nextTier = updates.playerTier ?? existing.playerTier;
  const nextSetCode = updates.setCode ?? existing.setCode;

  if (nextNormalizedName !== existing.normalizedName) {
    const [conflict] = await db
      .select({ id: players.id })
      .from(players)
      .where(eq(players.normalizedName, nextNormalizedName));
    if (conflict && conflict.id !== playerId) {
      throw new RoomServiceError(
        'DUPLICATE_PLAYER',
        `Another player named "${nextFullName}" already exists.`,
        409
      );
    }
  }

  const avatarConfig = generateDeterministicAvatarConfig({
    playerCode: existing.playerCode,
    fullName: nextFullName,
    primaryRole: nextRole,
    playerTier: nextTier,
    isOverseas: nextIsOverseas,
    cappedStatus: nextCappedStatus,
  });
  const valuation = resolvePlayerValuationMetadata({
    playerCode: existing.playerCode,
    fullName: nextFullName,
    setCode: nextSetCode,
    primaryRole: nextRole,
    basePriceCrores: nextBasePrice,
    isOverseas: nextIsOverseas,
    isCapped: nextCappedStatus === 'Capped',
  });

  try {
    const [updated] = await db
      .update(players)
      .set({
        fullName: nextFullName,
        normalizedName: nextNormalizedName,
        setCode: nextSetCode,
        setCategory: updates.setCategory ?? existing.setCategory,
        playerTier: nextTier,
        nationality: nextNationality,
        isOverseas: nextIsOverseas,
        age: updates.age !== undefined ? updates.age : existing.age,
        primaryRole: nextRole,
        battingStyle: updates.battingStyle
          ? cleanPlayerText(updates.battingStyle)
          : existing.battingStyle,
        bowlingStyle:
          updates.bowlingStyle !== undefined
            ? updates.bowlingStyle
            : existing.bowlingStyle,
        cappedStatus: nextCappedStatus,
        isCapped: nextCappedStatus === 'Capped',
        basePrice: nextBasePrice.toFixed(2),
        basePriceInr: getBasePriceInr(nextBasePrice),
        priceTier: updates.priceTier ?? getPriceTierFromBasePrice(nextBasePrice),
        pricingReason:
          updates.pricingReason !== undefined
            ? updates.pricingReason
            : existing.pricingReason,
        avatarId: existing.avatarId || avatarConfig.avatarId,
        avatarConfig,
        previousFranchise:
          updates.previousFranchise !== undefined
            ? updates.previousFranchise
            : existing.previousFranchise,
        profileImageUrl:
          updates.profileImageUrl !== undefined
            ? updates.profileImageUrl
            : existing.profileImageUrl,
        stats: updates.stats !== undefined ? updates.stats : existing.stats,
        auctionTier: valuation.auctionTier,
        playerRating: valuation.playerRating,
        reputationScore: valuation.reputationScore,
        battingImpact: valuation.battingImpact,
        bowlingImpact: valuation.bowlingImpact,
        allRoundValue: valuation.allRoundValue,
        consistencyScore: valuation.consistencyScore,
        roleScarcity: valuation.roleScarcity,
        expectedAuctionValue: valuation.expectedAuctionValue.toFixed(2),
        minimumCompetitiveValue: valuation.minimumCompetitiveValue.toFixed(2),
        maximumCompetitiveValue: valuation.maximumCompetitiveValue.toFixed(2),
        isAvailable:
          updates.isAvailable !== undefined
            ? updates.isAvailable
            : existing.isAvailable,
        updatedAt: new Date(),
      })
      .where(eq(players.id, playerId))
      .returning();

    return serializePlayerRecord(updated);
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      throw new RoomServiceError(
        'DUPLICATE_PLAYER',
        `Another player named "${nextFullName}" already exists.`,
        409
      );
    }
    throw err;
  }
  }, { operationName: 'update-player' });
}

export async function setPlayerAvailability(
  playerId: string,
  isAvailable: boolean
): Promise<PublicPlayerRecord> {
  return updatePlayer(playerId, { isAvailable });
}
