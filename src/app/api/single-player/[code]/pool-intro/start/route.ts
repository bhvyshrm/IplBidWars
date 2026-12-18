import { NextRequest } from 'next/server';
import { startPoolIntroCountdownInSession } from '@/lib/services/auction-service';
import { authenticateSinglePlayerHuman } from '@/lib/services/single-player-service';
import {
  getSessionTokenFromRequest,
  handleApiError,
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

    const result = await startPoolIntroCountdownInSession(
      room.id,
      participant.id
    );
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
