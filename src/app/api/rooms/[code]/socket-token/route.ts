import { NextRequest, NextResponse } from 'next/server';
import { authenticateRoomParticipant } from '@/lib/services/room-service';
import { signSocketToken } from '@/lib/auth/guest-session';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'socket-token-ip', 20, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `socket-token:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many socket token requests. Please wait a moment before trying again.'
    );

    const socketToken = signSocketToken(participant.id, room.id);
    return NextResponse.json({
      socketToken,
      participantId: participant.id,
      roomId: room.id,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
