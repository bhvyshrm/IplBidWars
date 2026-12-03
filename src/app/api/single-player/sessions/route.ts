import { NextRequest, NextResponse } from 'next/server';
import { setRoomSessionCookie } from '@/lib/auth/guest-session';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { createSinglePlayerSessionSchema } from '@/lib/validation/single-player';
import {
  handleApiError,
  isRequestHttps,
  parseJsonBody,
} from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  try {
    enforceRequestRateLimit(request, 'create-solo', 30, 60_000);
    const input = await parseJsonBody(request, createSinglePlayerSessionSchema);
    const result = await createSinglePlayerSession(input);

    const response = NextResponse.json(
      {
        room: result.room,
        session: result.session,
        auction: mapSessionToAuctionStateSnapshot(result.session),
        currentParticipantId: result.participantId,
        redirectUrl: `/single-player/${result.room.code}`,
      },
      { status: 201 }
    );

    setRoomSessionCookie(
      response,
      result.room.code,
      result.sessionToken,
      isRequestHttps(request)
    );
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
