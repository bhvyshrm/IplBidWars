import { NextRequest } from 'next/server';
import { reauctionLotInSession } from '@/lib/services/auction-service';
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
    enforceRequestRateLimit(request, 'sp-reauction-ip', 20, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateSinglePlayerHuman(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `sp-reauction:${room.code}`,
      10,
      60_000,
      'Too many re-auction requests. Please wait a moment before trying again.'
    );

    let requirePoolIntro = false;
    try {
      const body = (await request.json()) as { requirePoolIntro?: unknown };
      if (body?.requirePoolIntro === true) {
        requirePoolIntro = true;
      }
    } catch {
      // Optional JSON body
    }

    const result = await reauctionLotInSession(room.id, participant.id, {
      requirePoolIntro,
    });
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
