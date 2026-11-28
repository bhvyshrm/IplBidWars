import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/auth/admin-auth';
import { handleApiError, parseJsonBody } from '@/lib/api/route-helpers';
import {
  countAvailablePlayers,
  countFilteredPlayers,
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
      setCode: searchParams.get('setCode') ?? undefined,
      cappedStatus: searchParams.get('cappedStatus') ?? undefined,
      priceTier: searchParams.get('priceTier') ?? undefined,
      page: searchParams.get('page') ?? undefined,
      limit: searchParams.get('limit') ?? undefined,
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

    const [playerList, totalFiltered, availableCount] = await Promise.all([
      listPlayers(parsed.data),
      countFilteredPlayers(parsed.data),
      countAvailablePlayers(),
    ]);

    return NextResponse.json({
      players: playerList,
      total: totalFiltered,
      availableCount,
      page: parsed.data.page ?? 1,
      limit: parsed.data.limit ?? totalFiltered,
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
