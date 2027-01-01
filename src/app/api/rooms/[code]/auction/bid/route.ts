import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import { placeBidInSession } from '@/lib/services/auction-service';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import {
  getSessionTokenFromRequest,
  handleApiError,
  parseJsonBody,
} from '@/lib/api/route-helpers';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

const placeBidSchema = z
  .object({
    expectedAmount: z.number().positive().finite().optional(),
    requestId: z.string().trim().min(1).max(120).optional(),
  })
  .optional()
  .default({});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-bid-ip', 120, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-bid:${room.code}:${participant.id}`,
      60,
      60_000,
      'Too many bid requests. Please slow down slightly.'
    );

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Use single-player endpoints for computer auction sessions.',
        400
      );
    }

    const body = await parseJsonBody(request, placeBidSchema);
    const result = await placeBidInSession(
      room.id,
      participant.id,
      body.expectedAmount,
      { requestId: body.requestId }
    );

    if (!result.ok) {
      const status =
        result.code === 'UNAUTHORIZED'
          ? 401
          : result.code === 'FORBIDDEN' || result.code === 'PARTICIPANT_LEFT'
          ? 403
          : result.code === 'ROOM_NOT_FOUND'
          ? 404
          : result.code === 'STALE_BID' ||
            result.code === 'ALREADY_LEADING' ||
            result.code === 'ALREADY_PASSED' ||
            result.code === 'LOT_NOT_ACTIVE' ||
            result.code === 'TIMER_EXPIRED' ||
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
      deduplicated: result.deduplicated,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
