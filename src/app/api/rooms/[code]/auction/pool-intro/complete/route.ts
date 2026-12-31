import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import { completePoolIntroCountdownInSession } from '@/lib/services/auction-service';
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
    enforceRequestRateLimit(request, 'room-pool-intro-complete-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-pool-intro-complete:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many pool-intro completion requests. Please wait a moment before trying again.'
    );

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Use single-player endpoints for computer auction sessions.',
        400
      );
    }

    const result = await completePoolIntroCountdownInSession(room.id);

    if (!result.ok) {
      const status =
        result.code === 'ROOM_NOT_FOUND'
          ? 404
          : result.code === 'COUNTDOWN_IN_PROGRESS'
          ? 409
          : 400;
      return NextResponse.json(
        { code: result.code, error: result.error },
        { status }
      );
    }

    const auctionSnapshot = mapSessionToAuctionStateSnapshot(result.session);
    if (!result.deduplicated) {
      await emitInternalRoomEvent(room.id, 'auction:state', {
        auction: auctionSnapshot,
      });
    }

    return NextResponse.json({
      ok: true,
      session: result.session,
      auction: auctionSnapshot,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
