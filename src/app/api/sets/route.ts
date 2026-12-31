import { NextRequest, NextResponse } from 'next/server';
import { getSetOverviewCatalog } from '@/lib/services/set-service';
import { authenticateRoomParticipant } from '@/lib/services/room-service';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';

export async function GET(request: NextRequest) {
  try {
    const rawRoomCode = request.nextUrl.searchParams.get('roomCode');
    const normalizedRoomCode =
      rawRoomCode && rawRoomCode.trim().length > 0
        ? normalizeRoomCode(rawRoomCode)
        : undefined;

    if (normalizedRoomCode) {
      enforceRequestRateLimit(request, 'sets-room-read', 60, 60_000);
      const sessionToken = getSessionTokenFromRequest(
        request,
        normalizedRoomCode
      );
      await authenticateRoomParticipant(normalizedRoomCode, sessionToken);
    }

    const includePlayers =
      request.nextUrl.searchParams.get('includePlayers') === 'true';
    const catalog = await getSetOverviewCatalog({
      roomCode: normalizedRoomCode,
    });

    return NextResponse.json({
      sets: catalog.sets,
      ...(includePlayers ? { playersBySet: catalog.playersBySet } : {}),
      setO: catalog.setO,
      currentSetCode: catalog.currentSetCode,
      roomStatus: catalog.roomStatus,
      totalCatalogPlayers: catalog.totalCatalogPlayers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
