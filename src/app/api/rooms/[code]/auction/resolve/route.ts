import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import { resolveCurrentLotInSession } from '@/lib/services/auction-service';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-resolve-ip', 60, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-resolve:${room.code}:${participant.id}`,
      30,
      60_000,
      'Too many lot resolution requests. Please wait a moment.'
    );

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Use single-player endpoints for computer auction sessions.',
        400
      );
    }

    const result = await resolveCurrentLotInSession(room.id, {
      requireTimerExpired: true,
    });

    if (!result.ok) {
      const status =
        result.code === 'ROOM_NOT_FOUND'
          ? 404
          : result.code === 'TIMER_ACTIVE'
          ? 409
          : 400;
      return NextResponse.json(
        { code: result.code, error: result.error },
        { status }
      );
    }

    const auctionSnapshot = mapSessionToAuctionStateSnapshot(result.session);
    await emitInternalRoomEvent(room.id, 'auction:state', {
      auction: auctionSnapshot,
    });

    return NextResponse.json({
      ok: true,
      session: result.session,
      auction: auctionSnapshot,
      resolvedOutcome: result.resolvedOutcome,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
