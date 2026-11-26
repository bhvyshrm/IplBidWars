import { NextRequest, NextResponse } from 'next/server';
import { getRoomByCode } from '@/lib/services/room-service';
import { signSocketToken } from '@/lib/auth/guest-session';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const result = await getRoomByCode(code, sessionToken);

    const socketToken = result.currentParticipantId
      ? signSocketToken(result.currentParticipantId, result.room.id)
      : null;

    return NextResponse.json({
      room: result.room,
      currentParticipantId: result.currentParticipantId,
      socketToken,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
