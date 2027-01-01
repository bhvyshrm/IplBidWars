import { DatabaseConfigError } from '@/lib/neon-env';

export type DbHealthStatus =
  | 'DATABASE_URL_INVALID'
  | 'DB_CONNECTION_FAILED'
  | 'DB_COMPUTE_WAKING'
  | 'DB_QUOTA_EXCEEDED'
  | 'DB_SCHEMA_NOT_READY'
  | 'DB_READY';

export type DbErrorCategory =
  | 'DATABASE_URL_INVALID'
  | 'DB_QUOTA_EXCEEDED'
  | 'DB_COMPUTE_WAKING'
  | 'DB_CONNECTION_FAILED'
  | 'DB_SCHEMA_NOT_READY'
  | 'NON_TRANSIENT_SQL'
  | 'OTHER';

export interface DbErrorClassification {
  category: DbErrorCategory;
  transient: boolean;
  wakeSignal: boolean;
  pgCode: string | null;
  httpStatus: number | null;
  message: string;
  causeMessage: string;
  sanitizedDetail: string;
  isWebSocketErrorEvent: boolean;
}

export interface DbRetryOptions {
  /** Total attempts including the initial try (default: 4). */
  maxAttempts?: number;
  /** Base backoff delay in ms (default: 450 in runtime, 15 in test). */
  baseDelayMs?: number;
  /** Upper bound for single backoff sleep in ms (default: 2500). */
  maxDelayMs?: number;
  /** Hard cap for total elapsed retry duration in ms (default: 18000). */
  maxTotalWaitMs?: number;
  /** Label used in sanitized server logs. */
  operationName?: string;
  /** Whether concurrent transient failures should coalesce onto one wake probe. */
  coalesceWake?: boolean;
  /** Optional custom sleep function (primarily for deterministic testing). */
  sleepFn?: (ms: number) => Promise<void>;
  /** Optional custom random source in [0, 1) for deterministic testing. */
  randomFn?: () => number;
  /** Optional hook invoked before each retry wait. */
  onRetry?: (info: {
    attempt: number;
    maxAttempts: number;
    delayMs: number;
    classification: DbErrorClassification;
  }) => void;
}

export const DB_RETRY_DEFAULTS = {
  maxAttempts: 4,
  baseDelayMs: 450,
  testBaseDelayMs: 15,
  maxDelayMs: 2_500,
  maxTotalWaitMs: 18_000,
} as const;

const globalForResilience = globalThis as unknown as {
  __iplBidWarsDbWakePromise?: Promise<void> | null;
  __iplBidWarsDbComputeWaking?: boolean;
  __iplBidWarsDbLastWakeAttemptAt?: number;
};

const NON_TRANSIENT_SQL_CODES = new Set([
  '22P02', // invalid text representation
  '23502', // not_null_violation
  '23503', // foreign_key_violation
  '23505', // unique_violation
  '23514', // check_violation
  '42601', // syntax_error
]);

const SCHEMA_ERROR_CODES = new Set([
  '42P01', // undefined_table
  '42703', // undefined_column
  '42704', // undefined_object
]);

const AUTH_OR_PERM_CODES = new Set([
  '28P01', // invalid_password
  '28000', // invalid_authorization_specification
  '3D000', // invalid_catalog_name (database does not exist)
  '42501', // insufficient_privilege
]);

const TRANSIENT_PG_CODES = new Set([
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08004', // sqlserver_rejected_establishment_of_sqlconnection
  '08006', // connection_failure
  '40001', // serialization_failure
  '40P01', // deadlock_detected
  '53300', // too_many_connections
  '57P01', // admin_shutdown (Neon compute suspend/restart)
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now (compute starting up)
]);

const TRANSIENT_NODE_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EAI_AGAIN',
  'ENOTFOUND',
  'EPIPE',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
  'UND_ERR_HEADERS_TIMEOUT',
  'REQUEST_TIMEOUT',
]);

export function sanitizeDbErrorMessage(text: string): string {
  return text.replace(
    /postgres(?:ql)?:\/\/[^\s'"]+/gi,
    'postgresql://***REDACTED***'
  );
}

export function extractDbErrorDetails(err: unknown): {
  message: string;
  causeMessage: string;
  pgCode: string | null;
  httpStatus: number | null;
  name: string | null;
  isWebSocketErrorEvent: boolean;
} {
  if (!err || typeof err !== 'object') {
    return {
      message: sanitizeDbErrorMessage(String(err ?? '')),
      causeMessage: '',
      pgCode: null,
      httpStatus: null,
      name: null,
      isWebSocketErrorEvent: false,
    };
  }

  const rec = err as {
    name?: unknown;
    message?: unknown;
    code?: unknown;
    status?: unknown;
    statusCode?: unknown;
    type?: unknown;
    cause?: {
      name?: unknown;
      message?: unknown;
      code?: unknown;
      status?: unknown;
      statusCode?: unknown;
      type?: unknown;
    };
  };

  const name = typeof rec.name === 'string' ? rec.name : null;
  const message =
    typeof rec.message === 'string' ? sanitizeDbErrorMessage(rec.message) : '';
  const causeMessage =
    typeof rec.cause?.message === 'string'
      ? sanitizeDbErrorMessage(rec.cause.message)
      : '';
  const pgCode =
    typeof rec.cause?.code === 'string'
      ? rec.cause.code
      : typeof rec.code === 'string'
      ? rec.code
      : null;

  const rawStatus =
    typeof rec.status === 'number'
      ? rec.status
      : typeof rec.statusCode === 'number'
      ? rec.statusCode
      : typeof rec.cause?.status === 'number'
      ? rec.cause.status
      : typeof rec.cause?.statusCode === 'number'
      ? rec.cause.statusCode
      : null;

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
    httpStatus: rawStatus,
    name,
    isWebSocketErrorEvent,
  };
}

export function classifyDbError(err: unknown): DbErrorClassification {
  const details = extractDbErrorDetails(err);
  const combinedLower = `${details.message} ${details.causeMessage}`.toLowerCase();
  const sanitizedDetail = [
    details.pgCode ? `code=${details.pgCode}` : null,
    details.httpStatus ? `status=${details.httpStatus}` : null,
    details.causeMessage ||
      details.message ||
      (details.isWebSocketErrorEvent
        ? 'WebSocket connection error'
        : 'Database error'),
  ]
    .filter(Boolean)
    .join(' ');

  if (
    err instanceof DatabaseConfigError ||
    details.pgCode === 'DATABASE_URL_MISSING' ||
    details.pgCode === 'DATABASE_URL_INVALID' ||
    details.pgCode === 'ERR_INVALID_URL' ||
    combinedLower.includes('database_url environment variable is not set') ||
    combinedLower.includes('database_url environment variable is invalid') ||
    combinedLower.includes('invalid url')
  ) {
    return {
      category: 'DATABASE_URL_INVALID',
      transient: false,
      wakeSignal: false,
      pgCode: details.pgCode,
      httpStatus: details.httpStatus,
      message: details.message,
      causeMessage: details.causeMessage,
      sanitizedDetail,
      isWebSocketErrorEvent: details.isWebSocketErrorEvent,
    };
  }

  if (
    details.pgCode === '53000' ||
    details.httpStatus === 402 ||
    combinedLower.includes('exceeded the quota') ||
    combinedLower.includes('quota exceeded') ||
    combinedLower.includes('compute time quota') ||
    combinedLower.includes('data transfer quota') ||
    /\bhttp\s*402\b/.test(combinedLower)
  ) {
    return {
      category: 'DB_QUOTA_EXCEEDED',
      transient: false,
      wakeSignal: false,
      pgCode: details.pgCode,
      httpStatus: details.httpStatus,
      message: details.message,
      causeMessage: details.causeMessage,
      sanitizedDetail,
      isWebSocketErrorEvent: details.isWebSocketErrorEvent,
    };
  }

  if (details.pgCode && SCHEMA_ERROR_CODES.has(details.pgCode)) {
    return {
      category: 'DB_SCHEMA_NOT_READY',
      transient: false,
      wakeSignal: false,
      pgCode: details.pgCode,
      httpStatus: details.httpStatus,
      message: details.message,
      causeMessage: details.causeMessage,
      sanitizedDetail,
      isWebSocketErrorEvent: details.isWebSocketErrorEvent,
    };
  }

  if (details.pgCode && NON_TRANSIENT_SQL_CODES.has(details.pgCode)) {
    return {
      category: 'NON_TRANSIENT_SQL',
      transient: false,
      wakeSignal: false,
      pgCode: details.pgCode,
      httpStatus: details.httpStatus,
      message: details.message,
      causeMessage: details.causeMessage,
      sanitizedDetail,
      isWebSocketErrorEvent: details.isWebSocketErrorEvent,
    };
  }

  if (
    (details.pgCode && AUTH_OR_PERM_CODES.has(details.pgCode)) ||
    combinedLower.includes('password authentication failed') ||
    combinedLower.includes('permission denied')
  ) {
    return {
      category: 'DB_CONNECTION_FAILED',
      transient: false,
      wakeSignal: false,
      pgCode: details.pgCode,
      httpStatus: details.httpStatus,
      message: details.message,
      causeMessage: details.causeMessage,
      sanitizedDetail,
      isWebSocketErrorEvent: details.isWebSocketErrorEvent,
    };
  }

  if (
    details.name === 'RoomServiceError' ||
    details.name === 'ZodError'
  ) {
    return {
      category: 'OTHER',
      transient: false,
      wakeSignal: false,
      pgCode: details.pgCode,
      httpStatus: details.httpStatus,
      message: details.message,
      causeMessage: details.causeMessage,
      sanitizedDetail,
      isWebSocketErrorEvent: details.isWebSocketErrorEvent,
    };
  }

  const explicitWakeSignal =
    details.pgCode === '57P03' ||
    combinedLower.includes('endpoint is starting') ||
    combinedLower.includes('compute is starting') ||
    combinedLower.includes('database system is starting') ||
    combinedLower.includes('starting up') ||
    combinedLower.includes('compute was suspended') ||
    combinedLower.includes('waking up');

  const isTransientHttpStatus =
    details.httpStatus === 502 ||
    details.httpStatus === 503 ||
    details.httpStatus === 504;

  const isTransientError =
    explicitWakeSignal ||
    isTransientHttpStatus ||
    details.isWebSocketErrorEvent ||
    details.name === 'AbortError' ||
    details.name === 'TimeoutError' ||
    (details.pgCode !== null &&
      (TRANSIENT_PG_CODES.has(details.pgCode) ||
        TRANSIENT_NODE_CODES.has(details.pgCode))) ||
    combinedLower.includes('fetch failed') ||
    combinedLower.includes('error connecting to database') ||
    combinedLower.includes('connection terminated') ||
    combinedLower.includes('client has encountered a connection error') ||
    combinedLower.includes('cannot use a pool after calling end') ||
    combinedLower.includes('not queryable') ||
    combinedLower.includes('socket hang up') ||
    combinedLower.includes('control plane request failed') ||
    combinedLower.includes('timed out') ||
    combinedLower.includes('timeout') ||
    combinedLower.includes('econnreset') ||
    combinedLower.includes('econnrefused') ||
    combinedLower.includes('etimedout') ||
    combinedLower.includes('eai_again') ||
    combinedLower.includes('enotfound') ||
    combinedLower.includes('websocket');

  if (isTransientError) {
    return {
      category: 'DB_COMPUTE_WAKING',
      transient: true,
      wakeSignal: explicitWakeSignal || combinedLower.includes('fetch failed') || details.pgCode === '57P01',
      pgCode: details.pgCode,
      httpStatus: details.httpStatus,
      message: details.message,
      causeMessage: details.causeMessage,
      sanitizedDetail,
      isWebSocketErrorEvent: details.isWebSocketErrorEvent,
    };
  }

  return {
    category: 'OTHER',
    transient: false,
    wakeSignal: false,
    pgCode: details.pgCode,
    httpStatus: details.httpStatus,
    message: details.message,
    causeMessage: details.causeMessage,
    sanitizedDetail,
    isWebSocketErrorEvent: details.isWebSocketErrorEvent,
  };
}

export function isDbComputeWakingNow(): boolean {
  return Boolean(
    globalForResilience.__iplBidWarsDbWakePromise ||
      globalForResilience.__iplBidWarsDbComputeWaking
  );
}

export function resetDbWakeStateForTests(): void {
  globalForResilience.__iplBidWarsDbWakePromise = null;
  globalForResilience.__iplBidWarsDbComputeWaking = false;
  globalForResilience.__iplBidWarsDbLastWakeAttemptAt = undefined;
}

export function computeBackoffDelayMs(
  retryIndex: number,
  options?: {
    baseDelayMs?: number;
    maxDelayMs?: number;
    randomFn?: () => number;
  }
): number {
  const defaultBase =
    process.env.NODE_ENV === 'test'
      ? DB_RETRY_DEFAULTS.testBaseDelayMs
      : DB_RETRY_DEFAULTS.baseDelayMs;
  const base = Math.max(1, options?.baseDelayMs ?? defaultBase);
  const maxDelay = Math.max(base, options?.maxDelayMs ?? DB_RETRY_DEFAULTS.maxDelayMs);
  const exp = Math.min(maxDelay, base * Math.pow(2, Math.max(0, retryIndex)));
  const rand = options?.randomFn ? options.randomFn() : Math.random();
  const clampedRand = Math.min(0.9999, Math.max(0, rand));
  // Equal jitter in [0.75 * exp, 1.0 * exp] prevents synchronized retry bursts
  return Math.max(1, Math.min(maxDelay, Math.round(exp * (0.75 + 0.25 * clampedRand))));
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Coalesces concurrent wake-up probes onto a single in-flight promise so
 * multiple requests hitting an idle Neon compute do not stampede connections.
 */
export async function wakeDbComputeOnce(
  probeFn: () => Promise<void>
): Promise<void> {
  if (globalForResilience.__iplBidWarsDbWakePromise) {
    return globalForResilience.__iplBidWarsDbWakePromise;
  }

  globalForResilience.__iplBidWarsDbComputeWaking = true;
  globalForResilience.__iplBidWarsDbLastWakeAttemptAt = Date.now();

  let promise: Promise<void> | null = null;
  promise = (async () => {
    try {
      await probeFn();
      globalForResilience.__iplBidWarsDbComputeWaking = false;
    } finally {
      if (globalForResilience.__iplBidWarsDbWakePromise === promise) {
        globalForResilience.__iplBidWarsDbWakePromise = null;
      }
    }
  })();

  globalForResilience.__iplBidWarsDbWakePromise = promise;
  return promise;
}

/**
 * Executes an async database operation with bounded exponential backoff + jitter
 * for transient connection / Neon compute wake-up failures.
 * Never retries non-transient SQL errors, quota exhaustion, or invalid URLs.
 */
export async function withDbRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options?: DbRetryOptions & {
    wakeProbeFn?: () => Promise<void>;
  }
): Promise<{ result: T; attempts: number; recoveredFromTransient: boolean }> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? DB_RETRY_DEFAULTS.maxAttempts);
  const maxTotalWaitMs = Math.max(
    100,
    options?.maxTotalWaitMs ?? DB_RETRY_DEFAULTS.maxTotalWaitMs
  );
  const sleep = options?.sleepFn ?? defaultSleep;
  const startedAtMs = Date.now();
  let recoveredFromTransient = false;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (
      attempt === 0 &&
      options?.coalesceWake !== false &&
      globalForResilience.__iplBidWarsDbWakePromise
    ) {
      try {
        await globalForResilience.__iplBidWarsDbWakePromise;
      } catch {
        // Proceed to run the operation itself so it gets its own bounded error handling
      }
    }

    try {
      const result = await operation(attempt);
      if (attempt > 0) {
        recoveredFromTransient = true;
      }
      globalForResilience.__iplBidWarsDbComputeWaking = false;
      return {
        result,
        attempts: attempt + 1,
        recoveredFromTransient,
      };
    } catch (err) {
      const classification = classifyDbError(err);
      const elapsedMs = Date.now() - startedAtMs;
      const isLastAttempt = attempt >= maxAttempts - 1;

      if (!classification.transient || isLastAttempt || elapsedMs >= maxTotalWaitMs) {
        globalForResilience.__iplBidWarsDbComputeWaking = false;
        throw err;
      }

      globalForResilience.__iplBidWarsDbComputeWaking = true;

      const rawDelayMs = computeBackoffDelayMs(attempt, {
        baseDelayMs: options?.baseDelayMs,
        maxDelayMs: options?.maxDelayMs,
        randomFn: options?.randomFn,
      });
      const remainingBudgetMs = Math.max(0, maxTotalWaitMs - elapsedMs);
      const delayMs = Math.min(rawDelayMs, remainingBudgetMs);

      if (delayMs <= 0) {
        throw err;
      }

      if (process.env.NODE_ENV !== 'test') {
        console.warn(
          `[db-retry] op=${options?.operationName ?? 'query'} attempt=${attempt + 1}/${maxAttempts} status=${classification.category} detail="${classification.sanitizedDetail}" retryingInMs=${delayMs}`
        );
      }

      options?.onRetry?.({
        attempt: attempt + 1,
        maxAttempts,
        delayMs,
        classification,
      });

      await sleep(delayMs);

      if (
        options?.wakeProbeFn &&
        options?.coalesceWake !== false &&
        !globalForResilience.__iplBidWarsDbWakePromise
      ) {
        // Coalesce subsequent callers onto one wake-up probe if compute is cold
        try {
          await wakeDbComputeOnce(options.wakeProbeFn);
          // Wake probe succeeded; proceed immediately to the operation attempt
          recoveredFromTransient = true;
          continue;
        } catch (wakeErr) {
          const wakeClass = classifyDbError(wakeErr);
          if (!wakeClass.transient) {
            throw wakeErr;
          }
          // Otherwise fall through to next retry attempt
        }
      }
    }
  }

  throw new Error('Database retry loop exited unexpectedly.');
}

/**
 * Maps an error observed after retry exhaustion (or without retry) to one of
 * the 6 canonical health diagnostic states without inventing Neon control-plane state.
 */
export function resolveHealthStatusFromError(
  err: unknown,
  options?: { wakeInProgress?: boolean }
): {
  dbStatus: DbHealthStatus;
  retryable: boolean;
  classification: DbErrorClassification;
} {
  const classification = classifyDbError(err);

  if (classification.category === 'DATABASE_URL_INVALID') {
    return { dbStatus: 'DATABASE_URL_INVALID', retryable: false, classification };
  }

  if (classification.category === 'DB_QUOTA_EXCEEDED') {
    return { dbStatus: 'DB_QUOTA_EXCEEDED', retryable: false, classification };
  }

  if (classification.category === 'DB_SCHEMA_NOT_READY') {
    return { dbStatus: 'DB_SCHEMA_NOT_READY', retryable: false, classification };
  }

  const combinedLower = `${classification.message} ${classification.causeMessage}`.toLowerCase();
  const explicitStartupMessage =
    classification.pgCode === '57P03' ||
    combinedLower.includes('endpoint is starting') ||
    combinedLower.includes('compute is starting') ||
    combinedLower.includes('database system is starting') ||
    combinedLower.includes('starting up') ||
    combinedLower.includes('compute was suspended');

  if (
    explicitStartupMessage ||
    (classification.transient && options?.wakeInProgress)
  ) {
    return { dbStatus: 'DB_COMPUTE_WAKING', retryable: true, classification };
  }

  return {
    dbStatus: 'DB_CONNECTION_FAILED',
    retryable: classification.transient,
    classification,
  };
}
