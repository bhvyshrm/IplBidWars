import { NextRequest, NextResponse } from 'next/server';
import { getSetDetailByCode } from '@/lib/services/set-service';
import { handleApiError } from '@/lib/api/route-helpers';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ setCode: string }> }
) {
  try {
    const { setCode } = await context.params;
    const roomCode = request.nextUrl.searchParams.get('roomCode') ?? undefined;
    const detail = await getSetDetailByCode(setCode, { roomCode });

    return NextResponse.json(detail);
  } catch (err) {
    return handleApiError(err);
  }
}
