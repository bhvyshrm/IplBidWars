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
import {
  enforceRequestKeyRateLimit,
  enforceRequestRateLimit,
} from '@/lib/api/rate-limit';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-settings-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-settings:${room.code}:${participant.id}`,
      20,
      60_000,
      'Too many settings updates. Please wait a moment before trying again.'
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
