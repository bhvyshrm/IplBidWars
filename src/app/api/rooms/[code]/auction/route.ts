import { NextRequest, NextResponse } from 'next/server';
import {
  getAuctionSessionByRoomCode,
  reconcilePoolIntroByRoomId,
} from '@/lib/services/auction-service';
import { getRoomByCode, RoomServiceError } from '@/lib/services/room-service';
import { getSessionTokenFromRequest, handleApiError } from '@/lib/api/route-helpers';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, currentParticipantId } = await getRoomByCode(code, sessionToken);

    if (room.gameMode === 'single_player' && !currentParticipantId) {
      throw new RoomServiceError(
        'UNAUTHORIZED',
        'Authentication is required to inspect this single-player auction.',
        401
      );
    }

    let result = await getAuctionSessionByRoomCode(code);
    if (
      result.session &&
      result.session.status === 'active' &&
      result.session.introPhase === 'countdown' &&
      result.session.introCountdownEndsAt &&
      Date.now() >= Date.parse(result.session.introCountdownEndsAt)
    ) {
      const reconciled = await reconcilePoolIntroByRoomId(room.id);
      if (reconciled) {
        result = { ...result, session: reconciled };
      }
    }

    return NextResponse.json({
      initialized: Boolean(result.session),
      session: result.session,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
