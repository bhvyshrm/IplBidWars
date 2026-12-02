import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import {
  clearAdminSessionCookie,
  isAdminAuthenticated,
  setAdminSessionCookie,
  verifyAdminKey,
} from '@/lib/auth/admin-auth';
import { handleApiError, parseJsonBody } from '@/lib/api/route-helpers';
import { enforceRequestRateLimit } from '@/lib/api/rate-limit';
import { RoomServiceError } from '@/lib/services/room-service';

const adminLoginSchema = z.object({
  adminKey: z.string().min(1, 'Administrator access key is required.'),
});

export async function GET(request: NextRequest) {
  return NextResponse.json({
    authenticated: isAdminAuthenticated(request),
  });
}

export async function POST(request: NextRequest) {
  try {
    enforceRequestRateLimit(request, 'admin-login', 12, 60_000);
    const { adminKey } = await parseJsonBody(request, adminLoginSchema);
    if (!verifyAdminKey(adminKey)) {
      throw new RoomServiceError(
        'INVALID_ADMIN_KEY',
        'Invalid administrator access key.',
        401
      );
    }

    const response = NextResponse.json({ authenticated: true });
    setAdminSessionCookie(response);
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  clearAdminSessionCookie(response);
  return response;
}
