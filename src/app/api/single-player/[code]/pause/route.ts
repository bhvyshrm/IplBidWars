import { NextRequest } from 'next/server';
import { setPausedInSession } from '@/lib/services/auction-service';
import { authenticateSinglePlayerHuman } from '@/lib/services/single-player-service';
import { singlePlayerPauseSchema } from '@/lib/validation/single-player';
import {
  getSessionTokenFromRequest,
  handleApiError,
  parseJsonBody,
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
    enforceRequestRateLimit(request, 'sp-pause-ip', 40, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateSinglePlayerHuman(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `sp-pause:${room.code}`,
      30,
      60_000,
      'Too many pause requests. Please wait a moment before trying again.'
    );

    const { paused } = await parseJsonBody(request, singlePlayerPauseSchema);
    const result = await setPausedInSession(room.id, participant.id, paused);
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
