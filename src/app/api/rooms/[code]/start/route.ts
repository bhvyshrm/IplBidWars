import { NextRequest, NextResponse } from 'next/server';
import {
  authenticateRoomParticipant,
  startAuction,
} from '@/lib/services/room-service';
import { getAuctionSessionByRoomId } from '@/lib/services/auction-service';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';
import {
  getSessionTokenFromRequest,
  handleApiError,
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
    enforceRequestRateLimit(request, 'room-start-ip', 20, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const { room, participant } = await authenticateRoomParticipant(
      code,
      sessionToken
    );
    enforceRequestKeyRateLimit(
      `room-start:${room.code}:${participant.id}`,
      10,
      60_000,
      'Too many auction start requests. Please wait a moment before trying again.'
    );

    let initialSetCode: string | undefined;
    let requirePoolIntro = false;
    try {
      const body = (await request.json()) as {
        setCode?: unknown;
        requirePoolIntro?: unknown;
      };
      if (typeof body?.setCode === 'string' && body.setCode.trim().length > 0) {
        initialSetCode = body.setCode.trim().toUpperCase();
      }
      if (body?.requirePoolIntro === true) {
        requirePoolIntro = true;
      }
    } catch {
      // Optional JSON body
    }

    const updatedRoom = await startAuction(room.id, participant.id, {
      initialSetCode,
      requirePoolIntro,
    });
    const auctionSession = await getAuctionSessionByRoomId(room.id);

    await emitInternalRoomEvent(room.id, 'room:starting', {
      roomCode: updatedRoom.code,
      redirectUrl: `/auction/${updatedRoom.code}`,
      room: updatedRoom,
    });

    return NextResponse.json({
      room: updatedRoom,
      auctionSession,
      redirectUrl: `/auction/${updatedRoom.code}`,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
