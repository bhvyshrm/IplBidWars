import { NextRequest, NextResponse } from 'next/server';
import { getRoomByCode, RoomServiceError } from '@/lib/services/room-service';
import { countAvailablePlayers } from '@/lib/services/player-service';
import { signSocketToken } from '@/lib/auth/guest-session';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const [result, eligiblePlayerCount] = await Promise.all([
      getRoomByCode(code, sessionToken),
      countAvailablePlayers(),
    ]);

    if (
      result.room.gameMode === 'single_player' &&
      !result.currentParticipantId
    ) {
      throw new RoomServiceError(
        'UNAUTHORIZED',
        'Single-player session requires valid session authentication.',
        401
      );
    }

    const socketToken =
      result.currentParticipantId && result.room.gameMode !== 'single_player'
        ? signSocketToken(result.currentParticipantId, result.room.id)
        : null;

    return NextResponse.json({
      room: result.room,
      currentParticipantId: result.currentParticipantId,
      socketToken,
      eligiblePlayerCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
