import { NextRequest, NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { RoomServiceError } from '@/lib/services/room-service';

export function getSessionTokenFromRequest(
  request: NextRequest,
  roomCode: string
): string | null {
  return request.cookies.get(getRoomCookieName(roomCode))?.value ?? null;
}

export async function parseJsonBody<T>(
  request: NextRequest,
  schema: ZodType<T>
): Promise<T> {
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    throw new RoomServiceError('INVALID_JSON', 'Invalid JSON request body.', 400);
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new RoomServiceError(
      'VALIDATION_ERROR',
      firstIssue?.message || 'Invalid request input.',
      400
    );
  }
  return parsed.data;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof RoomServiceError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
      },
      { status: err.status }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: err.issues[0]?.message || 'Validation failed.',
        code: 'VALIDATION_ERROR',
      },
      { status: 400 }
    );
  }

  console.error('[api/rooms] Unexpected error:', err);
  return NextResponse.json(
    {
      error: 'An unexpected server error occurred. Please try again.',
      code: 'INTERNAL_ERROR',
    },
    { status: 500 }
  );
}
