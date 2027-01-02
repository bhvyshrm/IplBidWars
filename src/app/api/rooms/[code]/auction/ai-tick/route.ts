import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

const roomAiTickSchema = z.object({
  expectedStateVersion: z.coerce.number().int().positive().optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-ai-tick-ip', 180, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room } = await authenticateRoomParticipant(code, sessionToken);

    if (room.gameMode === 'single_player') {
      throw new RoomServiceError(
        'SINGLE_PLAYER_ROOM',
        'Use single-player endpoints for computer auction sessions.',
        400
      );
    }

    enforceRequestKeyRateLimit(
      `room-ai-tick:${room.code}`,
      180,
      60_000,
      'Too many AI tick requests. Please wait a moment before trying again.'
    );

    let expectedStateVersion: number | undefined;
    try {
      const raw = await request.json();
      const parsed = roomAiTickSchema.safeParse(raw);
      if (parsed.success) {
        expectedStateVersion = parsed.data.expectedStateVersion;
      }
    } catch {
      // Optional JSON body
    }

    const result = await processPendingAiTurnInSession(room.id, {
      expectedStateVersion,
      skipSnapshotWhenTooEarly: true,
    });

    if (!result.ok) {
      const status =
        result.code === 'ROOM_NOT_FOUND' || result.code === 'AUCTION_NOT_INITIALIZED'
          ? 404
          : result.code === 'INVALID_GAME_MODE'
          ? 400
          : 500;
      return NextResponse.json(
        { code: result.code, error: result.error },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      acted: result.acted,
      reason: result.reason,
      ...(result.session
        ? {
            session: result.session,
            auction: mapSessionToAuctionStateSnapshot(result.session),
          }
        : {}),
      ...(result.nextAiActionAt !== undefined
        ? { nextAiActionAt: result.nextAiActionAt }
        : {}),
      ...(result.serverNow !== undefined ? { serverNow: result.serverNow } : {}),
      resolvedOutcome: result.resolvedOutcome,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
