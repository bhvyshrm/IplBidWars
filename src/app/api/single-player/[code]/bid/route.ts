import { NextRequest } from 'next/server';
import { placeSinglePlayerBidByCode } from '@/lib/services/auction-service';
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
    const { expectedAmount, requestId, compact } = await parseJsonBody(
      request,
      singlePlayerBidSchema
    );
    const result = await placeSinglePlayerBidByCode(
      code,
      sessionToken,
      expectedAmount,
      {
        requestId,
        compact,
      }
    );
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
