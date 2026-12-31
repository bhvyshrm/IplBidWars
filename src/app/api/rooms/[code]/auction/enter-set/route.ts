import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import { enterSetInSession } from '@/lib/services/auction-service';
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

const enterSetSchema = z.object({
  setCode: z.string().trim().min(1, 'Set code is required.').max(4),
  requirePoolIntro: z.boolean().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-enter-set-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-enter-set:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many set-change requests. Please wait a moment before trying again.'
    );

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Use single-player endpoints for computer auction sessions.',
        400
      );
    }

    const { setCode, requirePoolIntro } = await parseJsonBody(
      request,
      enterSetSchema
    );
    const result = await enterSetInSession(room.id, participant.id, setCode, {
      requirePoolIntro,
    });

    if (!result.ok) {
      const status =
        result.code === 'FORBIDDEN'
          ? 403
          : result.code === 'ROOM_NOT_FOUND'
          ? 404
          : result.code === 'SET_COMPLETED' || result.code === 'BIDDING_IN_PROGRESS'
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
