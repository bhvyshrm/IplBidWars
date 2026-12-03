import { NextRequest, NextResponse } from 'next/server';
import { createRoomSchema } from '@/lib/validation/rooms';
import { createRoom } from '@/lib/services/room-service';
import { setRoomSessionCookie } from '@/lib/auth/guest-session';
import {
  handleApiError,
  isRequestHttps,
  parseJsonBody,
} from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';

export async function POST(request: NextRequest) {
  try {
    enforceRequestRateLimit(request, 'create-room', 30, 60_000);
    const input = await parseJsonBody(request, createRoomSchema);
    const result = await createRoom(input);

    const response = NextResponse.json(
      {
        room: result.room,
        currentParticipantId: result.participantId,
        socketToken: result.socketToken,
      },
      { status: 201 }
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
