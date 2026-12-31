import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateRoomParticipant,
  removeParticipant,
} from '@/lib/services/room-service';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ code: string; participantId: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-remove-participant-ip', 30, 60_000);
    const { code, participantId } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-remove-participant:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many remove-participant requests. Please wait a moment before trying again.'
    );

    const updatedRoom = await removeParticipant(
      room.id,
      participant.id,
      participantId
    );

    await emitInternalRoomEvent(room.id, 'participant:removed', {
      removedParticipantId: participantId,
      room: updatedRoom,
    });

    return NextResponse.json({
      room: updatedRoom,
      currentParticipantId: participant.id,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
