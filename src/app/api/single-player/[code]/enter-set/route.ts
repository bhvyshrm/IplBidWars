import { NextRequest } from 'next/server';
import { enterSetInSession } from '@/lib/services/auction-service';
import { authenticateSinglePlayerHuman } from '@/lib/services/single-player-service';
import { singlePlayerEnterSetSchema } from '@/lib/validation/single-player';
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
    enforceRequestRateLimit(request, 'sp-enter-set-ip', 40, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateSinglePlayerHuman(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `sp-enter-set:${room.code}`,
      30,
      60_000,
      'Too many set-change requests. Please wait a moment before trying again.'
    );

    const { setCode, requirePoolIntro } = await parseJsonBody(
      request,
      singlePlayerEnterSetSchema
    );
    const result = await enterSetInSession(room.id, participant.id, setCode, {
      requirePoolIntro,
    });
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
