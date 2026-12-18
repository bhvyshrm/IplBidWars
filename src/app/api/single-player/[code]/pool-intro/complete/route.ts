import { NextRequest } from 'next/server';
import { completePoolIntroCountdownInSession } from '@/lib/services/auction-service';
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
    const { room } = await authenticateSinglePlayerHuman(code, sessionToken);

    const result = await completePoolIntroCountdownInSession(room.id);
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
