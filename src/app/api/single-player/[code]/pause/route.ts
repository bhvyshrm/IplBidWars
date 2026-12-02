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

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateSinglePlayerHuman(
      code,
      sessionToken
    );

    const { paused } = await parseJsonBody(request, singlePlayerPauseSchema);
    const result = await setPausedInSession(room.id, participant.id, paused);
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
