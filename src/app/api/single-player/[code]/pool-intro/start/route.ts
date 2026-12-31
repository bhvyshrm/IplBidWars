import { NextRequest } from 'next/server';
import { startPoolIntroCountdownInSession } from '@/lib/services/auction-service';
import { authenticateSinglePlayerHuman } from '@/lib/services/single-player-service';
import {
  getSessionTokenFromRequest,
  handleApiError,
  toAuctionMutationResponse,
} from '@/lib/api/route-helpers';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'sp-pool-intro-start-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateSinglePlayerHuman(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `sp-pool-intro-start:${room.code}`,
      20,
      60_000,
      'Too many pool-intro requests. Please wait a moment before trying again.'
    );

    const result = await startPoolIntroCountdownInSession(
      room.id,
      participant.id
    );
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
