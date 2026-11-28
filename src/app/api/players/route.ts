import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import { handleApiError, parseJsonBody } from '@/lib/api/route-helpers';
import {
  countAvailablePlayers,
  createPlayer,
  listPlayers,
} from '@/lib/services/player-service';
import {
  createPlayerSchema,
  playerFilterSchema,
} from '@/lib/validation/players';
import { RoomServiceError } from '@/lib/services/room-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const rawAvailable = searchParams.get('available');

    const parsed = playerFilterSchema.safeParse({
      search: searchParams.get('search') ?? undefined,
      nationality: searchParams.get('nationality') ?? undefined,
      role: searchParams.get('role') ?? undefined,
      availableOnly:
        rawAvailable === 'true'
          ? true
          : rawAvailable === 'false'
          ? false
          : undefined,
    });

    if (!parsed.success) {
      throw new RoomServiceError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message || 'Invalid player filter parameters.',
        400
      );
    }

    const [playerList, availableCount] = await Promise.all([
      listPlayers(parsed.data),
      countAvailablePlayers(),
    ]);

    return NextResponse.json({
      players: playerList,
      total: playerList.length,
      availableCount,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    requireAdminAuth(request);
    const input = await parseJsonBody(request, createPlayerSchema);
    const player = await createPlayer(input);

    return NextResponse.json({ player }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
