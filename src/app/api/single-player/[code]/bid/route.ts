import { NextRequest } from 'next/server';
import { placeSinglePlayerBidByCode } from '@/lib/services/auction-service';
import { singlePlayerBidSchema } from '@/lib/validation/single-player';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import { hashSessionToken } from '@/lib/auth/guest-session';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
  getClientIp,
} from '@/lib/api/rate-limit';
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
    enforceRequestRateLimit(request, 'sp-bid', 40, 10_000);
    const { code } = await context.params;
    const normalizedCode = normalizeRoomCode(code);
    const sessionToken = getSessionTokenFromRequest(request, normalizedCode);
    const sessionKey = sessionToken
      ? hashSessionToken(sessionToken).slice(0, 16)
      : getClientIp(request);
    enforceRequestKeyRateLimit(
      `sp-bid-session:${normalizedCode}:${sessionKey}`,
      15,
      10_000,
      'Too many bid requests. Please slow down and try again.'
    );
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
