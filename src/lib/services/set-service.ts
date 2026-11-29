import { eq } from 'drizzle-orm';
import { getDb } from '@/db';
import { players } from '@/db/schema';
import { getAdjacentSetCodes, getSetMeta, isMainSetCode } from '@/lib/auction-rules';
import { mapAuctionPlayerStatusToUi } from '@/lib/auction-mappers';
import { generateDeterministicAvatarConfig } from '@/lib/avatar-system';
import { getAuctionSessionByRoomCode } from '@/lib/services/auction-service';
import { getRoomByCode, RoomServiceError } from '@/lib/services/room-service';
import {
  buildSetOverviewsFromPlayers,
  getAccentColorForSetRole,
  mapRoleToSetUi,
  type SetDetailPayload,
  type SetOverviewCatalogPayload,
  type SetOverviewPlayer,
} from '@/lib/set-overview';
import type { SetOUnsoldEntry } from '@/lib/realtime/auction-types';

/**
 * Loads the authoritative set overview catalog directly from PostgreSQL.
 * When `roomCode` is provided, merges live room auction session statuses,
 * sold prices, winning franchises, and Set O unsold log without mutating any state.
 */
export async function getSetOverviewCatalog(options?: {
  roomCode?: string;
}): Promise<SetOverviewCatalogPayload & { playersBySet: Record<string, SetOverviewPlayer[]> }> {
  const db = getDb();

  let roomStatus: string | null = null;
  let currentPlayerId: string | null = null;
  let setOUnSoldLog: SetOUnsoldEntry[] = [];
  let overviewPlayers: SetOverviewPlayer[] = [];

  if (options?.roomCode && options.roomCode.trim().length > 0) {
    const code = options.roomCode.trim().toUpperCase().replace(/^#/, '');
    const roomLookup = await getRoomByCode(code);
    roomStatus = roomLookup.room.status;

    const sessionRes = await getAuctionSessionByRoomCode(code);
    if (sessionRes.session && sessionRes.session.players.length > 0) {
      currentPlayerId = sessionRes.session.currentPlayer?.playerId ?? null;
      setOUnSoldLog = sessionRes.session.setOUnSoldLog;
      overviewPlayers = sessionRes.session.players.map((sp) => {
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
          setCode: sp.setCode.toUpperCase(),
          setCategory: sp.setCategory,
          playerTier: sp.playerTier,
          role: mapRoleToSetUi(sp.primaryRole),
          nationality: sp.nationality,
          isOverseas: sp.isOverseas,
          battingStyle: sp.battingStyle,
          bowlingStyle: sp.bowlingStyle,
          cappedStatus: sp.cappedStatus,
          isCapped: sp.isCapped,
          basePrice: sp.basePrice,
          basePriceInr: sp.basePriceInr,
          priceTier: sp.priceTier,
          pricingReason: sp.pricingReason,
          avatarId: sp.avatarId || avatarConfig.avatarId,
          avatarConfig,
          previousFranchise: sp.previousFranchise,
          stats: sp.stats,
          status: mapAuctionPlayerStatusToUi(sp.status),
          soldPrice: sp.finalSellingPrice ?? undefined,
          soldToFranchiseId: sp.winningFranchiseId ?? undefined,
          accentColor: getAccentColorForSetRole(sp.primaryRole),
          sequenceNumber: sp.sequenceNumber,
        };
      });
    }
  }

  if (overviewPlayers.length === 0) {
    const dbRows = await db
      .select()
      .from(players)
      .where(eq(players.isAvailable, true));

    overviewPlayers = dbRows.map((row) => {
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
        name: row.fullName,
        setCode: row.setCode.toUpperCase(),
        setCategory: row.setCategory,
        playerTier: row.playerTier,
        role: mapRoleToSetUi(row.primaryRole),
        nationality: row.nationality,
        isOverseas: row.isOverseas,
        battingStyle: row.battingStyle,
        bowlingStyle: row.bowlingStyle ?? null,
        cappedStatus: row.cappedStatus,
        isCapped: row.isCapped,
        basePrice: Number(row.basePrice),
        basePriceInr: row.basePriceInr,
        priceTier: row.priceTier,
        pricingReason: row.pricingReason,
        avatarId: row.avatarId || avatarConfig.avatarId,
        avatarConfig,
        previousFranchise: row.previousFranchise ?? null,
        stats: row.stats ?? null,
        status: 'UPCOMING',
        accentColor: getAccentColorForSetRole(row.primaryRole),
      };
    });
  }

  const built = buildSetOverviewsFromPlayers(overviewPlayers, {
    currentPlayerId,
    setOUnSoldLog,
    roomStatus,
  });

  return {
    sets: built.sets,
    playersBySet: built.playersBySet,
    setO: built.setO,
    currentSetCode: built.currentSetCode,
    roomStatus,
    totalCatalogPlayers: overviewPlayers.length,
  };
}

/**
 * Retrieves detailed information and ordered player list for a single auction set.
 */
export async function getSetDetailByCode(
  rawSetCode: string,
  options?: { roomCode?: string }
): Promise<SetDetailPayload> {
  const normalized = rawSetCode.trim().toUpperCase();
  const meta = getSetMeta(normalized);
  if (!meta) {
    throw new RoomServiceError(
      'INVALID_SET_CODE',
      `Unknown auction set "${rawSetCode}".`,
      404
    );
  }

  const catalog = await getSetOverviewCatalog(options);

  if (normalized === 'O') {
    return {
      set: {
        code: 'O',
        name: catalog.setO.name,
        category: catalog.setO.category,
        playerTier: catalog.setO.playerTier,
        primaryRole: 'Dynamic',
        order: 99,
        totalPlayers: catalog.setO.totalUnsold,
        pendingPlayers: 0,
        soldPlayers: 0,
        unsoldPlayers: catalog.setO.totalUnsold,
        status: catalog.setO.totalUnsold > 0 ? 'Completed' : 'Upcoming',
        basePriceDistribution: {
          price2Cr: catalog.setO.entries.filter((e) => e.basePrice >= 2).length,
          price1Cr: catalog.setO.entries.filter((e) => e.basePrice >= 1 && e.basePrice < 2).length,
          price50L: catalog.setO.entries.filter((e) => e.basePrice < 1).length,
        },
        previewPlayers: [],
        isCurrentSet: false,
      },
      players: [],
      navigation: getAdjacentSetCodes('O'),
      setO: catalog.setO,
      currentSetCode: catalog.currentSetCode,
      roomStatus: catalog.roomStatus,
    };
  }

  if (!isMainSetCode(normalized)) {
    throw new RoomServiceError(
      'INVALID_SET_CODE',
      `Unknown auction set "${rawSetCode}".`,
      404
    );
  }

  const setSummary = catalog.sets.find((s) => s.code === normalized)!;
  const setPlayers = catalog.playersBySet[normalized] ?? [];

  return {
    set: setSummary,
    players: setPlayers,
    navigation: getAdjacentSetCodes(normalized),
    currentSetCode: catalog.currentSetCode,
    roomStatus: catalog.roomStatus,
  };
}
