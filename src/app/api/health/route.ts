import { NextResponse } from 'next/server';
import { getSystemHealthSummary } from '@/lib/services/operations-service';

export const dynamic = 'force-dynamic';

export async function GET() {
  const health = await getSystemHealthSummary();
  return NextResponse.json(health, {
    status: health.ok ? 200 : 503,
  });
}
