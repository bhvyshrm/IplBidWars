import { NextRequest, NextResponse } from 'next/server';
import { getSystemHealthSummary } from '@/lib/services/operations-service';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';
import { handleApiError } from '@/lib/api/route-helpers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const forceRefresh = request.nextUrl.searchParams.get('refresh') === 'true';
    if (forceRefresh) {
      enforceRequestRateLimit(request, 'health-refresh', 10, 60_000);
    }
    const health = await getSystemHealthSummary({ forceRefresh });
    return NextResponse.json(health, {
      status: health.ok ? 200 : 503,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
