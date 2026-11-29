import { NextRequest, NextResponse } from 'next/server';
import { getSetOverviewCatalog } from '@/lib/services/set-service';
import { handleApiError } from '@/lib/api/route-helpers';

export async function GET(request: NextRequest) {
  try {
    const roomCode = request.nextUrl.searchParams.get('roomCode') ?? undefined;
    const includePlayers =
      request.nextUrl.searchParams.get('includePlayers') === 'true';
    const catalog = await getSetOverviewCatalog({ roomCode });

    return NextResponse.json({
      sets: catalog.sets,
      ...(includePlayers ? { playersBySet: catalog.playersBySet } : {}),
      setO: catalog.setO,
      currentSetCode: catalog.currentSetCode,
      roomStatus: catalog.roomStatus,
      totalCatalogPlayers: catalog.totalCatalogPlayers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
