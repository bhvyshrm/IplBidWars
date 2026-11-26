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
