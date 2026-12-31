import { NextRequest, NextResponse } from 'next/server';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { getSinglePlayerSessionState } from '@/lib/services/single-player-service';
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
    enforceRequestRateLimit(request, 'sp-read', 60, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const result = await getSinglePlayerSessionState(code, sessionToken);

    return NextResponse.json({
      room: result.room,
      session: result.session,
      auction: mapSessionToAuctionStateSnapshot(result.session),
      currentParticipantId: result.currentParticipantId,
      socketToken: result.socketToken,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
