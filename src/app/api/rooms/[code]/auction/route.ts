import { NextRequest, NextResponse } from 'next/server';
import {
  getAuctionSessionByRoomCode,
  reconcilePoolIntroByRoomId,
} from '@/lib/services/auction-service';
import { authenticateRoomParticipant } from '@/lib/services/room-service';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-auction-read', 60, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room } = await authenticateRoomParticipant(code, sessionToken);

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
