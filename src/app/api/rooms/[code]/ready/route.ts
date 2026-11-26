import { NextRequest, NextResponse } from 'next/server';
import { toggleReadySchema } from '@/lib/validation/rooms';
import {
  authenticateRoomParticipant,
  toggleReady,
} from '@/lib/services/room-service';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import {
  getSessionTokenFromRequest,
  handleApiError,
  parseJsonBody,
} from '@/lib/api/route-helpers';

export async function PATCH(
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
    const input = await parseJsonBody(request, toggleReadySchema);

    const updatedRoom = await toggleReady(
      room.id,
      participant.id,
      input.isReady
    );
    const updatedParticipant = updatedRoom.participants.find(
      (p) => p.id === participant.id
    );

    await emitInternalRoomEvent(room.id, 'ready:updated', {
      participantId: participant.id,
      isReady: updatedParticipant?.isReady ?? false,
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
