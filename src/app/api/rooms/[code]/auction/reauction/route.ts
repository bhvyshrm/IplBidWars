import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import { reauctionLotInSession } from '@/lib/services/auction-service';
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

const reauctionSchema = z
  .object({
    requirePoolIntro: z.boolean().optional(),
  })
  .optional()
  .default({});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-reauction-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-reauction:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many re-auction requests. Please wait a moment.'
    );

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Use single-player endpoints for computer auction sessions.',
        400
      );
    }

    const { requirePoolIntro } = await parseJsonBody(request, reauctionSchema);
    const result = await reauctionLotInSession(room.id, participant.id, {
      requirePoolIntro,
    });

    if (!result.ok) {
      const status =
        result.code === 'FORBIDDEN'
          ? 403
          : result.code === 'ROOM_NOT_FOUND'
          ? 404
          : result.code === 'INVALID_STATE' ||
            result.code === 'AUCTION_COMPLETED'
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
    });
  } catch (err) {
    return handleApiError(err);
  }
}
