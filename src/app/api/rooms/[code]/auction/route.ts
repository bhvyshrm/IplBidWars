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
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    // Supports 1s HTTP Live Sync polling for multiple players behind a shared NAT IP
    enforceRequestRateLimit(request, 'room-auction-read', 300, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-auction-read:${room.code}:${participant.id}`,
      90,
      60_000,
      'Too many auction sync requests. Please wait a moment before trying again.'
    );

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
