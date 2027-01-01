import { NextRequest, NextResponse } from 'next/server';
import { ZodError, type ZodType } from 'zod';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import {
  isDbComputeWakingNow,
  resolveHealthStatusFromError,
  sanitizeDbErrorMessage,
  type DbHealthStatus,
} from '@/lib/db/resilience';
import type {
  DbAuctionResult,
  DbCompactBidResult,
} from '@/lib/services/auction-service';
import { recordGameplayEventSafe } from '@/lib/services/operations-service';
import { RoomServiceError } from '@/lib/services/room-service';

export function isRequestHttps(request: NextRequest): boolean {
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto) {
    return forwardedProto === 'https';
  }
  return request.nextUrl.protocol === 'https:';
}

export function getSessionTokenFromRequest(
  request: NextRequest,
  roomCode: string
): string | null {
  return request.cookies.get(getRoomCookieName(roomCode))?.value ?? null;
}

interface ExtractedErrorInfo {
  message: string;
  causeMessage?: string;
  pgCode?: string;
  constraint?: string;
  table?: string;
  column?: string;
  isWebSocketErrorEvent: boolean;
}

function extractErrorInfo(err: unknown): ExtractedErrorInfo {
  if (!err || typeof err !== 'object') {
    return { message: String(err ?? ''), isWebSocketErrorEvent: false };
  }

  const rec = err as {
    message?: unknown;
    code?: unknown;
    constraint?: unknown;
    table?: unknown;
    column?: unknown;
    type?: unknown;
    cause?: {
      message?: unknown;
      code?: unknown;
      constraint?: unknown;
      table?: unknown;
      column?: unknown;
      type?: unknown;
    };
  };

  const causeMessage =
    typeof rec.cause?.message === 'string' && rec.cause.message.length > 0
      ? rec.cause.message
      : undefined;
  const topMessage =
    typeof rec.message === 'string' && rec.message.length > 0
      ? rec.message
      : undefined;
  const message = causeMessage ?? topMessage ?? '';
  const pgCode =
    typeof rec.code === 'string'
      ? rec.code
      : typeof rec.cause?.code === 'string'
      ? rec.cause.code
      : undefined;
  const constraint =
    typeof rec.constraint === 'string'
      ? rec.constraint
      : typeof rec.cause?.constraint === 'string'
      ? rec.cause.constraint
      : undefined;
  const table =
    typeof rec.table === 'string'
      ? rec.table
      : typeof rec.cause?.table === 'string'
      ? rec.cause.table
      : undefined;
  const column =
    typeof rec.column === 'string'
      ? rec.column
      : typeof rec.cause?.column === 'string'
      ? rec.cause.column
      : undefined;
  const isWebSocketErrorEvent =
    (rec.type === 'error' && !(err instanceof Error)) ||
    (rec.cause !== null &&
      typeof rec.cause === 'object' &&
      rec.cause.type === 'error' &&
      !(rec.cause instanceof Error));

  return {
    message,
    causeMessage,
    pgCode,
    constraint,
    table,
    column,
    isWebSocketErrorEvent,
  };
}

function sanitizeLogText(text: string): string {
  return sanitizeDbErrorMessage(text);
}

function classifyInfrastructureError(
  err: unknown,
  info: ExtractedErrorInfo
): {
  status: number;
  code: string;
  dbStatus?: DbHealthStatus;
  retryable?: boolean;
  error: string;
  skipDbTelemetry?: boolean;
} | null {
  const msgLower = info.message.toLowerCase();

  if (msgLower.includes('session_secret environment variable must be set')) {
    return {
      status: 503,
      code: 'SERVER_CONFIG_ERROR',
      error:
        'Server session secret is not configured. Set SESSION_SECRET (16+ characters) in your deployment environment variables and redeploy.',
    };
  }

  const resolved = resolveHealthStatusFromError(err, {
    wakeInProgress: isDbComputeWakingNow(),
  });

  if (resolved.dbStatus === 'DATABASE_URL_INVALID') {
    const isMissing =
      resolved.classification.pgCode === 'DATABASE_URL_MISSING' ||
      msgLower.includes('database_url environment variable is not set');
    return {
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      dbStatus: 'DATABASE_URL_INVALID',
      retryable: false,
      error: isMissing
        ? 'Database is not configured on the server (DATABASE_URL is missing). Configure Neon PostgreSQL, run migrations, and seed the player pool.'
        : 'Database connection string is invalid on the server (DATABASE_URL failed URI validation). Verify environment configuration without surrounding quotes or CLI prefixes.',
      skipDbTelemetry: true,
    };
  }

  if (resolved.dbStatus === 'DB_QUOTA_EXCEEDED') {
    return {
      status: 503,
      code: 'DB_CONNECTION_FAILED',
      dbStatus: 'DB_QUOTA_EXCEEDED',
      retryable: false,
      error:
        'Neon PostgreSQL compute or transfer quota has been exceeded. Please check Neon Console project quotas.',
      skipDbTelemetry: true,
    };
  }

  if (resolved.dbStatus === 'DB_COMPUTE_WAKING') {
    return {
      status: 503,
      code: 'DB_CONNECTION_FAILED',
      dbStatus: 'DB_COMPUTE_WAKING',
      retryable: true,
      error:
        'Database is waking up from idle sleep. Retrying automatically — your auction state is safe.',
      skipDbTelemetry: true,
    };
  }

  if (
    resolved.dbStatus === 'DB_CONNECTION_FAILED' ||
    resolved.classification.category === 'DB_CONNECTION_FAILED'
  ) {
    return {
      status: 503,
      code: 'DB_CONNECTION_FAILED',
      dbStatus: 'DB_CONNECTION_FAILED',
      retryable: resolved.retryable,
      error:
        'Unable to connect to the Neon PostgreSQL database. Check database connectivity and try again.',
      skipDbTelemetry: true,
    };
  }

  if (info.pgCode === '42P01') {
    const tableDetail = info.table ? ` (${info.table})` : '';
    return {
      status: 500,
      code: 'DB_SCHEMA_OUTDATED',
      dbStatus: 'DB_SCHEMA_NOT_READY',
      retryable: false,
      error: `Missing required database table${tableDetail}. Run database migrations (npm run db:migrate) and seed the player pool.`,
      skipDbTelemetry: true,
    };
  }

  if (info.pgCode === '42703') {
    const colDetail =
      info.table && info.column
        ? ` (${info.table}.${info.column})`
        : info.column
        ? ` (${info.column})`
        : '';
    return {
      status: 500,
      code: 'DB_SCHEMA_OUTDATED',
      dbStatus: 'DB_SCHEMA_NOT_READY',
      retryable: false,
      error: `Missing required database column${colDetail}. Run pending database migrations (npm run db:migrate).`,
      skipDbTelemetry: true,
    };
  }

  if (info.pgCode === '42704') {
    return {
      status: 500,
      code: 'DB_SCHEMA_OUTDATED',
      dbStatus: 'DB_SCHEMA_NOT_READY',
      retryable: false,
      error:
        'Database migration pending (missing required enum or type). Run database migrations (npm run db:migrate).',
      skipDbTelemetry: true,
    };
  }

  if (info.pgCode === '23505') {
    return {
      status: 409,
      code: 'DUPLICATE_CONFLICT',
      error: 'A conflicting record already exists. Please refresh and try again.',
    };
  }

  if (info.pgCode === '23503') {
    return {
      status: 400,
      code: 'INVALID_REFERENCE',
      error: 'Referenced session, participant, or player record could not be found.',
    };
  }

  if (info.pgCode === '23514' || info.pgCode === '23502') {
    return {
      status: 400,
      code: 'CONSTRAINT_VIOLATION',
      error: 'Submitted session configuration violates database rules.',
    };
  }

  return null;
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
    const headers: Record<string, string> = {};
    if (err.code === 'RATE_LIMITED') {
      const retryAfterSeconds =
        typeof err.retryAfterMs === 'number' && err.retryAfterMs > 0
          ? Math.max(1, Math.ceil(err.retryAfterMs / 1000))
          : 1;
      headers['Retry-After'] = String(retryAfterSeconds);
    }
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
      },
      { status: err.status, headers }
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

  const info = extractErrorInfo(err);
  const classified = classifyInfrastructureError(err, info);

  console.error(
    `[api] Error code=${classified?.code ?? 'INTERNAL_ERROR'} dbStatus=${classified?.dbStatus ?? '-'} pgCode=${info.pgCode ?? '-'} table=${info.table ?? '-'} column=${info.column ?? '-'} constraint=${info.constraint ?? '-'} msg=${sanitizeLogText(info.causeMessage || info.message || (info.isWebSocketErrorEvent ? 'WebSocket connection error' : 'Unexpected error'))}`
  );

  if (classified) {
    if (!classified.skipDbTelemetry) {
      void recordGameplayEventSafe({
        eventType: 'application_error',
        severity: 'error',
        message: `${classified.code}: ${info.message || classified.error}`.slice(0, 290),
      });
    }
    return NextResponse.json(
      {
        error: classified.error,
        code: classified.code,
        ...(classified.dbStatus ? { dbStatus: classified.dbStatus } : {}),
        ...(typeof classified.retryable === 'boolean'
          ? { retryable: classified.retryable }
          : {}),
      },
      { status: classified.status }
    );
  }

  void recordGameplayEventSafe({
    eventType: 'application_error',
    severity: 'error',
    message: info.message || 'Unexpected API error',
  });
  return NextResponse.json(
    {
      error: 'An unexpected server error occurred. Please try again.',
      code: 'INTERNAL_ERROR',
    },
    { status: 500 }
  );
}

function isCompactBidResult(
  result: DbAuctionResult | DbCompactBidResult
): result is DbCompactBidResult {
  return result.ok && 'compact' in result && result.compact === true;
}

export function toAuctionMutationResponse(
  result: DbAuctionResult | DbCompactBidResult
): NextResponse {
  if (!result.ok) {
    const status =
      result.code === 'FORBIDDEN' || result.code === 'UNAUTHORIZED'
        ? 403
        : result.code === 'ROOM_NOT_FOUND' || result.code === 'AUCTION_NOT_INITIALIZED'
        ? 404
        : result.code === 'SET_COMPLETED' ||
          result.code === 'AUCTION_COMPLETED' ||
          result.code === 'BIDDING_IN_PROGRESS' ||
          result.code === 'STALE_BID' ||
          result.code === 'ALREADY_LEADING' ||
          result.code === 'ALREADY_PASSED' ||
          result.code === 'LOT_STILL_OPEN' ||
          result.code === 'INVALID_STATE' ||
          result.code === 'COUNTDOWN_IN_PROGRESS' ||
          result.code === 'POOL_INTRO_ACTIVE'
        ? 409
        : 400;
    return NextResponse.json(
      { code: result.code, error: result.error },
      { status }
    );
  }

  if (isCompactBidResult(result)) {
    return NextResponse.json({
      ok: true,
      compact: true,
      delta: result.delta,
      ...(result.deduplicated ? { deduplicated: true } : {}),
    });
  }

  return NextResponse.json({
    ok: true,
    session: result.session,
    auction: mapSessionToAuctionStateSnapshot(result.session),
    resolvedOutcome: result.resolvedOutcome,
  });
}
