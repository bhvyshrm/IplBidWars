import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { authenticateRoomParticipant } from '@/lib/services/room-service';
import { enterSetInSession } from '@/lib/services/auction-service';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import {
  getSessionTokenFromRequest,
  handleApiError,
  parseJsonBody,
} from '@/lib/api/route-helpers';

const enterSetSchema = z.object({
  setCode: z.string().trim().min(1, 'Set code is required.').max(4),
});

export async function POST(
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

    const { setCode } = await parseJsonBody(request, enterSetSchema);
    const result = await enterSetInSession(room.id, participant.id, setCode);

    if (!result.ok) {
      const status =
        result.code === 'FORBIDDEN'
          ? 403
          : result.code === 'ROOM_NOT_FOUND'
          ? 404
          : result.code === 'SET_COMPLETED' || result.code === 'BIDDING_IN_PROGRESS'
          ? 409
          : 400;
      return NextResponse.json(
        { code: result.code, error: result.error },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      session: result.session,
      auction: mapSessionToAuctionStateSnapshot(result.session),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
