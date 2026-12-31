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
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-rules-ack-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-rules-ack:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many rules acknowledgement requests. Please wait a moment before trying again.'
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
