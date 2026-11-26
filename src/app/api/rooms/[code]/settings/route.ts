import { NextRequest, NextResponse } from 'next/server';
import { updateRoomSettingsSchema } from '@/lib/validation/rooms';
import {
  authenticateRoomParticipant,
  updateRoomSettings,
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
    const input = await parseJsonBody(request, updateRoomSettingsSchema);

    const updatedRoom = await updateRoomSettings(
      room.id,
      participant.id,
      input
    );

    await emitInternalRoomEvent(room.id, 'room:settings_updated', {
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
