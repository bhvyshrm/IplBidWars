import { NextRequest, NextResponse } from 'next/server';
import { selectFranchiseSchema } from '@/lib/validation/rooms';
import {
  authenticateRoomParticipant,
  selectFranchise,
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
    enforceRequestRateLimit(request, 'room-franchise-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-franchise:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many franchise selection requests. Please wait a moment before trying again.'
    );
    const input = await parseJsonBody(request, selectFranchiseSchema);

    const updatedRoom = await selectFranchise(
      room.id,
      participant.id,
      input.franchiseId
    );

    await emitInternalRoomEvent(room.id, 'franchise:updated', {
      participantId: participant.id,
      franchiseId: input.franchiseId,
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
