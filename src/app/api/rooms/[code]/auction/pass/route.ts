import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import { passLotInSession } from '@/lib/services/auction-service';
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
    enforceRequestRateLimit(request, 'room-pass-ip', 60, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-pass:${room.code}:${participant.id}`,
      30,
      60_000,
      'Too many pass requests. Please wait a moment.'
    );

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Use single-player endpoints for computer auction sessions.',
        400
      );
    }

    const result = await passLotInSession(room.id, participant.id);

    if (!result.ok) {
      const status =
        result.code === 'PARTICIPANT_LEFT'
          ? 403
          : result.code === 'ROOM_NOT_FOUND'
          ? 404
          : result.code === 'CANNOT_PASS_LEADING' ||
            result.code === 'ALREADY_PASSED' ||
            result.code === 'LOT_NOT_ACTIVE' ||
            result.code === 'POOL_INTRO_ACTIVE'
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
