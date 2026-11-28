import { and, asc, desc, eq, ilike, sql, type SQL } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  players,
  type PlayerCategoryRole,
  type PlayerRow,
  type VerifiedPlayerStats,
} from '@/db/schema';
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
  fullName: string;
  nationality: string;
  isOverseas: boolean;
  age: number | null;
  primaryRole: PlayerCategoryRole;
  battingStyle: string;
  bowlingStyle: string | null;
  basePrice: number;
  previousFranchise: string | null;
  profileImageUrl: string | null;
  stats: VerifiedPlayerStats | null;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export function serializePlayerRecord(row: PlayerRow): PublicPlayerRecord {
  return {
    id: row.id,
    fullName: row.fullName,
    nationality: row.nationality,
    isOverseas: row.isOverseas,
    age: row.age ?? null,
    primaryRole: row.primaryRole,
    battingStyle: row.battingStyle,
    bowlingStyle: row.bowlingStyle ?? null,
    basePrice: Number(row.basePrice),
    previousFranchise: row.previousFranchise ?? null,
    profileImageUrl: row.profileImageUrl ?? null,
    stats: row.stats ?? null,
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

export async function createPlayer(
  input: CreatePlayerInput
): Promise<PublicPlayerRecord> {
  const db = getDb();
  const fullName = cleanPlayerText(input.fullName);
  const normalizedName = normalizePlayerName(fullName);
  const nationality = cleanPlayerText(input.nationality);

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

  try {
    const [created] = await db
      .insert(players)
      .values({
        fullName,
        normalizedName,
        nationality,
        isOverseas: isOverseasNationality(nationality),
        age: input.age ?? null,
        primaryRole: input.primaryRole,
        battingStyle: cleanPlayerText(input.battingStyle),
        bowlingStyle: input.bowlingStyle ? cleanPlayerText(input.bowlingStyle) : null,
        basePrice: input.basePrice.toFixed(2),
        previousFranchise: input.previousFranchise
          ? cleanPlayerText(input.previousFranchise)
          : null,
        profileImageUrl: input.profileImageUrl ?? null,
        stats: input.stats ?? null,
        isAvailable: input.isAvailable ?? true,
      })
      .returning();

    return serializePlayerRecord(created);
  } catch (err) {
    if (isPgUniqueViolation(err)) {
      throw new RoomServiceError(
        'DUPLICATE_PLAYER',
        `A player named "${fullName}" already exists in the database.`,
        409
      );
    }
    throw err;
  }
}

export async function getPlayerById(
  playerId: string
): Promise<PublicPlayerRecord> {
  const db = getDb();
  const [row] = await db
    .select()
    .from(players)
    .where(eq(players.id, playerId));

  if (!row) {
    throw new RoomServiceError('PLAYER_NOT_FOUND', 'Player not found.', 404);
  }
  return serializePlayerRecord(row);
}

export async function listPlayers(
  filters: PlayerFilterInput = {}
): Promise<PublicPlayerRecord[]> {
  const db = getDb();
  const conditions: SQL[] = [];

  if (filters.search && filters.search.trim().length > 0) {
    const pattern = `%${cleanPlayerText(filters.search)}%`;
    conditions.push(ilike(players.fullName, pattern));
  }

  if (filters.nationality && filters.nationality.trim().length > 0) {
    const nat = cleanPlayerText(filters.nationality);
    if (nat.toLowerCase() === 'overseas') {
      conditions.push(eq(players.isOverseas, true));
    } else if (nat.toLowerCase() === 'indian') {
      conditions.push(eq(players.isOverseas, false));
    } else {
      conditions.push(ilike(players.nationality, nat));
    }
  }

  if (filters.role) {
    conditions.push(eq(players.primaryRole, filters.role));
  }

  if (filters.availableOnly) {
    conditions.push(eq(players.isAvailable, true));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select()
    .from(players)
    .where(whereClause)
    .orderBy(desc(players.basePrice), asc(players.fullName));

  return rows.map(serializePlayerRecord);
}

export async function countAvailablePlayers(): Promise<number> {
  const db = getDb();
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(players)
    .where(eq(players.isAvailable, true));

  return Number(row?.count ?? 0);
}

export async function updatePlayer(
  playerId: string,
  updates: UpdatePlayerInput
): Promise<PublicPlayerRecord> {
  const db = getDb();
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

  try {
    const [updated] = await db
      .update(players)
      .set({
        fullName: nextFullName,
        normalizedName: nextNormalizedName,
        nationality: nextNationality,
        isOverseas: isOverseasNationality(nextNationality),
        age: updates.age !== undefined ? updates.age : existing.age,
        primaryRole: updates.primaryRole ?? existing.primaryRole,
        battingStyle: updates.battingStyle
          ? cleanPlayerText(updates.battingStyle)
          : existing.battingStyle,
        bowlingStyle:
          updates.bowlingStyle !== undefined
            ? updates.bowlingStyle
            : existing.bowlingStyle,
        basePrice:
          updates.basePrice !== undefined
            ? updates.basePrice.toFixed(2)
            : existing.basePrice,
        previousFranchise:
          updates.previousFranchise !== undefined
            ? updates.previousFranchise
            : existing.previousFranchise,
        profileImageUrl:
          updates.profileImageUrl !== undefined
            ? updates.profileImageUrl
            : existing.profileImageUrl,
        stats: updates.stats !== undefined ? updates.stats : existing.stats,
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
}

export async function setPlayerAvailability(
  playerId: string,
  isAvailable: boolean
): Promise<PublicPlayerRecord> {
  return updatePlayer(playerId, { isAvailable });
}
