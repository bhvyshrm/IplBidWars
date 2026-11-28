import { NextRequest, NextResponse } from 'next/server';
import { getAuctionSessionByRoomCode } from '@/lib/services/auction-service';
import { handleApiError } from '@/lib/api/route-helpers';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const result = await getAuctionSessionByRoomCode(code);

    return NextResponse.json({
      initialized: Boolean(result.session),
      session: result.session,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
