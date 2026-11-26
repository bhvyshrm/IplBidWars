import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateRoomParticipant,
  leaveRoom,
} from '@/lib/services/room-service';
import { clearRoomSessionCookie } from '@/lib/auth/guest-session';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';

export async function POST(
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

    const result = await leaveRoom(room.id, participant.id);

    if (result.room) {
      await emitInternalRoomEvent(room.id, 'participant:left', {
        participantId: participant.id,
        newHostParticipantId: result.newHostParticipantId,
        room: result.room,
      });
    }

    const response = NextResponse.json({
      left: true,
      roomClosed: result.roomClosed,
      room: result.room,
    });
    clearRoomSessionCookie(response, code);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
