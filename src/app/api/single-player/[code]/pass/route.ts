import { NextRequest } from 'next/server';
import { passLotInSession } from '@/lib/services/auction-service';
import { authenticateSinglePlayerHuman } from '@/lib/services/single-player-service';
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
  toAuctionMutationResponse,
} from '@/lib/api/route-helpers';

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'sp-pass', 20, 10_000);
    const { code } = await context.params;
    const normalizedCode = normalizeRoomCode(code);
    const sessionToken = getSessionTokenFromRequest(request, normalizedCode);
    const sessionKey = sessionToken
      ? hashSessionToken(sessionToken).slice(0, 16)
      : getClientIp(request);
    enforceRequestKeyRateLimit(
      `sp-pass-session:${normalizedCode}:${sessionKey}`,
      10,
      10_000,
      'Too many pass requests. Please wait a moment before trying again.'
    );
    const { room, participant } = await authenticateSinglePlayerHuman(
      code,
      sessionToken
    );

    const result = await passLotInSession(room.id, participant.id);
    return toAuctionMutationResponse(result);
  } catch (err) {
    return handleApiError(err);
  }
}
