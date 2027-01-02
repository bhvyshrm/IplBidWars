import { NextRequest, NextResponse } from 'next/server';
import { configureAiFillSchema } from '@/lib/validation/rooms';
import {
  authenticateRoomParticipant,
  configureMultiplayerAiFill,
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

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    enforceRequestRateLimit(request, 'room-ai-fill-ip', 30, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-ai-fill:${room.code}:${participant.id}`,
      30,
      60_000,
      'Too many AI team updates. Please wait a moment before trying again.'
    );

    const input = await parseJsonBody(request, configureAiFillSchema);
    const updatedRoom = await configureMultiplayerAiFill(
      room.id,
      participant.id,
      input
    );

    await emitInternalRoomEvent(room.id, 'room:updated', {
      room: updatedRoom,
    });

    return NextResponse.json({
      ok: true,
      room: updatedRoom,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
