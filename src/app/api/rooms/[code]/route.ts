import { NextRequest, NextResponse } from 'next/server';
import { getRoomByCode, RoomServiceError } from '@/lib/services/room-service';
import { countAvailablePlayers } from '@/lib/services/player-service';
import { signSocketToken } from '@/lib/auth/guest-session';
import {
  getSessionTokenFromRequest,
  handleApiError,
} from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    // Supports 1.5s HTTP Live Sync lobby polling for multiple players behind a shared NAT IP
    enforceRequestRateLimit(request, 'room-read', 300, 60_000);
    const { code } = await context.params;
    const sessionToken = getSessionTokenFromRequest(request, code);
    const result = await getRoomByCode(code, sessionToken);

    if (result.matchedLeftParticipant) {
      throw new RoomServiceError(
        'FORBIDDEN',
        'You have left this auction room and can no longer access it.',
        403
      );
    }

    if (!result.currentParticipantId) {
      if (result.room.gameMode === 'single_player') {
        throw new RoomServiceError(
          'UNAUTHORIZED',
          'Single-player session requires valid session authentication.',
          401
        );
      }

      // Direct invite links to /lobby/[code] need minimal join-gate metadata
      // without exposing participant names, IDs, room title, purse, or settings.
      const humanParticipantCount = result.room.participants.filter(
        (p) => !p.isAi && p.participantStatus !== 'left'
      ).length;
      const aiOpponentCount = result.room.participants.filter(
        (p) => p.isAi && p.participantStatus !== 'left'
      ).length;

      return NextResponse.json({
        room: {
          code: result.room.code,
          status: result.room.status,
          gameMode: result.room.gameMode,
          participantCount: result.room.participants.length,
          humanParticipantCount,
          aiOpponentCount,
          maxParticipants: result.room.maxParticipants,
          participants: [],
          requiresAuth: true,
        },
        requiresAuth: true,
        currentParticipantId: null,
        socketToken: null,
      });
    }

    const eligiblePlayerCount = await countAvailablePlayers();
    const socketToken =
      result.room.gameMode !== 'single_player'
        ? signSocketToken(result.currentParticipantId, result.room.id)
        : null;

    return NextResponse.json({
      room: result.room,
      currentParticipantId: result.currentParticipantId,
      socketToken,
      eligiblePlayerCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
