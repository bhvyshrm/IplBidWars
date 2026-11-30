import { NextRequest, NextResponse } from 'next/server';
import { acknowledgeRulesSchema } from '@/lib/validation/rooms';
import {
  acknowledgeRules,
  authenticateRoomParticipant,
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
    const input = await parseJsonBody(request, acknowledgeRulesSchema);

    const updatedRoom = await acknowledgeRules(
      room.id,
      participant.id,
      input.acknowledged
    );
    const updatedParticipant = updatedRoom.participants.find(
      (p) => p.id === participant.id
    );

    await emitInternalRoomEvent(room.id, 'rules:acknowledged', {
      participantId: participant.id,
      rulesAcknowledged: updatedParticipant?.rulesAcknowledged ?? false,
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
