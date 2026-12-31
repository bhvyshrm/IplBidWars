import { NextRequest, NextResponse } from 'next/server';
import { getSetDetailByCode } from '@/lib/services/set-service';
import { authenticateRoomParticipant } from '@/lib/services/room-service';
import { normalizeRoomCode } from '@/lib/validation/rooms';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ setCode: string }> }
) {
  try {
    const { setCode } = await context.params;
    const rawRoomCode = request.nextUrl.searchParams.get('roomCode');
    const normalizedRoomCode =
      rawRoomCode && rawRoomCode.trim().length > 0
        ? normalizeRoomCode(rawRoomCode)
        : undefined;

    if (normalizedRoomCode) {
      enforceRequestRateLimit(request, 'set-detail-room-read', 60, 60_000);
      const sessionToken = getSessionTokenFromRequest(
        request,
        normalizedRoomCode
      );
      await authenticateRoomParticipant(normalizedRoomCode, sessionToken);
    }

    const detail = await getSetDetailByCode(setCode, {
      roomCode: normalizedRoomCode,
    });

    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}
