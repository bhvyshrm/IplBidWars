import { NextRequest, NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import type { DbAuctionResult } from '@/lib/services/auction-service';
import { recordGameplayEventSafe } from '@/lib/services/operations-service';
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
  void recordGameplayEventSafe({
    eventType: 'application_error',
    severity: 'error',
    message: err instanceof Error ? err.message : 'Unexpected API error',
  });
  return NextResponse.json(
    {
      error: 'An unexpected server error occurred. Please try again.',
      code: 'INTERNAL_ERROR',
    },
    { status: 500 }
  );
}

export function toAuctionMutationResponse(result: DbAuctionResult): NextResponse {
  if (!result.ok) {
    const status =
      result.code === 'FORBIDDEN' || result.code === 'UNAUTHORIZED'
        ? 403
        : result.code === 'ROOM_NOT_FOUND' || result.code === 'AUCTION_NOT_INITIALIZED'
        ? 404
        : result.code === 'SET_COMPLETED' ||
          result.code === 'BIDDING_IN_PROGRESS' ||
          result.code === 'STALE_BID' ||
          result.code === 'ALREADY_LEADING' ||
          result.code === 'ALREADY_PASSED' ||
          result.code === 'LOT_STILL_OPEN' ||
          result.code === 'INVALID_STATE'
        ? 409
        : 400;
    return NextResponse.json(
      { code: result.code, error: result.error },
      { status }
    );
  }

  return NextResponse.json({
    ok: true,
    session: result.session,
    auction: mapSessionToAuctionStateSnapshot(result.session),
    resolvedOutcome: result.resolvedOutcome,
  });
}
