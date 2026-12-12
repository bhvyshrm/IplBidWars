import { NextRequest, NextResponse } from 'next/server';
import { getSystemHealthSummary } from '@/lib/services/operations-service';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const forceRefresh = request.nextUrl.searchParams.get('refresh') === 'true';
  const health = await getSystemHealthSummary({ forceRefresh });
  return NextResponse.json(health, {
    status: health.ok ? 200 : 503,
  });
}
