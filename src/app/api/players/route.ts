import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import {
  getSessionTokenFromRequest,
  handleApiError,
  parseJsonBody,
} from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';
import {
  countAvailablePlayers,
  countFilteredPlayers,
  createPlayer,
  listPlayers,
  listRoomUnsoldPlayers,
} from '@/lib/services/player-service';
import {
  createPlayerSchema,
  playerFilterSchema,
} from '@/lib/validation/players';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const rawAvailable = searchParams.get('available');
    const rawUnsold = searchParams.get('unsold');
    const rawAuctionStatus = searchParams.get('auctionStatus') ?? undefined;
    const rawRoomCode = searchParams.get('roomCode') ?? undefined;

    const parsed = playerFilterSchema.safeParse({
      search: searchParams.get('search') ?? undefined,
      nationality: searchParams.get('nationality') ?? undefined,
      role: searchParams.get('role') ?? undefined,
      setCode: searchParams.get('setCode') ?? undefined,
      cappedStatus: searchParams.get('cappedStatus') ?? undefined,
      priceTier: searchParams.get('priceTier') ?? undefined,
      auctionStatus: rawAuctionStatus,
      unsold: rawUnsold === 'true' ? true : undefined,
      roomCode: rawRoomCode,
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
      availableOnly:
        rawAvailable === 'true'
          ? true
          : rawAvailable === 'false'
          ? false
          : undefined,
    });

    if (!parsed.success) {
      throw new RoomServiceError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid player filter parameters.',
        400
      );
    }

    const normalizedRoomCode =
      parsed.data.roomCode && parsed.data.roomCode.trim().length > 0
        ? normalizeRoomCode(parsed.data.roomCode)
        : undefined;

    if (normalizedRoomCode) {
      enforceRequestRateLimit(request, 'players-room-read', 60, 60_000);
      const sessionToken = getSessionTokenFromRequest(
        request,
        normalizedRoomCode
      );
      await authenticateRoomParticipant(normalizedRoomCode, sessionToken);
    }

    const isRoomSetOQuery =
      Boolean(normalizedRoomCode) &&
      (parsed.data.unsold === true ||
        parsed.data.setCode?.toUpperCase() === 'O' ||
        parsed.data.auctionStatus === 'unsold');

    if (isRoomSetOQuery && normalizedRoomCode) {
      const [unsoldResult, availableCount] = await Promise.all([
        listRoomUnsoldPlayers(normalizedRoomCode, parsed.data),
        countAvailablePlayers(),
      ]);
      const limit = parsed.data.limit ?? unsoldResult.total;
      const page = parsed.data.page ?? 1;
      const totalPages =
        limit > 0 ? Math.max(1, Math.ceil(unsoldResult.total / limit)) : 1;

      return NextResponse.json({
        players: unsoldResult.players,
        total: unsoldResult.total,
        availableCount,
        page,
        limit,
        totalPages,
      });
    }

    const [playerList, totalFiltered, availableCount] = await Promise.all([
      listPlayers(parsed.data),
      countFilteredPlayers(parsed.data),
      countAvailablePlayers(),
    ]);

    const limit = parsed.data.limit ?? totalFiltered;
    const page = parsed.data.page ?? 1;
    const totalPages = limit > 0 ? Math.max(1, Math.ceil(totalFiltered / limit)) : 1;

    return NextResponse.json({
      players: playerList,
      total: totalFiltered,
      availableCount,
      page,
      limit,
      totalPages,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdminAuth(request);
    const input = await parseJsonBody(request, createPlayerSchema);
    const player = await createPlayer(input);

    return NextResponse.json({ player }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
