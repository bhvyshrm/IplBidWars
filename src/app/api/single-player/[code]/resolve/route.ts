import { NextRequest } from 'next/server';
import { resolveCurrentLotInSession } from '@/lib/services/auction-service';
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
    enforceRequestRateLimit(request, 'sp-resolve-ip', 60, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room } = await authenticateSinglePlayerHuman(code, sessionToken);
    enforceRequestKeyRateLimit(
      `sp-resolve:${room.code}`,
      45,
      60_000,
      'Too many lot-resolve requests. Please wait a moment before trying again.'
    );

    const result = await resolveCurrentLotInSession(room.id);
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
