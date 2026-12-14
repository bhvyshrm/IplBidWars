import { NextRequest } from 'next/server';
import { placeBidInSession } from '@/lib/services/auction-service';
import { authenticateSinglePlayerHuman } from '@/lib/services/single-player-service';
import { singlePlayerBidSchema } from '@/lib/validation/single-player';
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

    const { expectedAmount, requestId } = await parseJsonBody(
      request,
      singlePlayerBidSchema
    );
    const result = await placeBidInSession(room.id, participant.id, expectedAmount, {
      requestId,
    });
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
