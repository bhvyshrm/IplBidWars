import { NextRequest, NextResponse } from 'next/server';
import { authenticateRoomParticipant } from '@/lib/services/room-service';
import { signSocketToken } from '@/lib/auth/guest-session';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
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
