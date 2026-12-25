import { NextRequest, NextResponse } from 'next/server';
import { joinRoomSchema, normalizeRoomCode } from '@/lib/validation/rooms';
import { joinRoom } from '@/lib/services/room-service';
import { setRoomSessionCookie } from '@/lib/auth/guest-session';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import {
  getSessionTokenFromRequest,
  handleApiError,
  isRequestHttps,
  parseJsonBody,
} from '@/lib/api/route-helpers';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  try {
    enforceRequestRateLimit(request, 'join-room', 45, 60_000);
    const input = await parseJsonBody(request, joinRoomSchema);
    const normalizedCode = normalizeRoomCode(input.code);
    enforceRequestKeyRateLimit(
      `join-room-code:${normalizedCode}`,
      30,
      60_000,
      'Too many join attempts for this room. Please wait a moment before trying again.'
    );
    const existingToken = getSessionTokenFromRequest(request, normalizedCode);

    const result = await joinRoom(input, existingToken);

    await emitInternalRoomEvent(result.room.id, 'participant:joined', {
      participantId: result.participantId,
      room: result.room,
    });

    const response = NextResponse.json(
      {
        room: result.room,
        currentParticipantId: result.participantId,
        socketToken: result.socketToken,
        rejoined: result.rejoined,
      },
      { status: 200 }
    );

    setRoomSessionCookie(
      response,
      result.room.code,
      result.sessionToken,
      isRequestHttps(request)
    );
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
