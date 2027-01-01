import { createRequire } from 'node:module';
import { Pool, neonConfig } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import { getNeonPostgresUrl } from '@/lib/neon-env';
import {
  withDbRetry,
  type DbRetryOptions,
} from '@/lib/db/resilience';
import * as schema from './schema';

export type AppDatabase = NeonDatabase<typeof schema>;

export const DB_FETCH_TIMEOUT_MS = 12_000;
export const DB_CONNECTION_TIMEOUT_MS = 12_000;

const globalForDb = globalThis as unknown as {
  __iplBidWarsPool?: Pool;
  __iplBidWarsPoolUrl?: string;
  __iplBidWarsDb?: AppDatabase;
  __iplBidWarsTestDb?: AppDatabase | null;
  __iplBidWarsTransportConfigured?: boolean;
  __iplBidWarsPersistentPool?: boolean;
};

function createBoundedFetch(): typeof fetch {
  return async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const controller = new AbortController();
    const externalSignal = init?.signal;
    let timedOut = false;

    const onExternalAbort = () => controller.abort();
    if (externalSignal) {
      if (externalSignal.aborted) {
        controller.abort();
      } else {
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    const timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, DB_FETCH_TIMEOUT_MS);

    try {
      return await globalThis.fetch(input, {
        ...init,
        signal: controller.signal,
      });
    } catch (err) {
      if (timedOut) {
        const timeoutErr = new Error(
          `Neon HTTP query timed out after ${DB_FETCH_TIMEOUT_MS}ms while waiting for database response.`
        ) as Error & { code?: string };
        timeoutErr.name = 'TimeoutError';
        timeoutErr.code = 'ETIMEDOUT';
        throw timeoutErr;
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  };
}

function configureNeonTransport(): void {
  // Route single non-transactional queries via stateless HTTP fetch in serverless
  // environments to avoid WebSocket setup overhead / stale frozen sockets, while
  // letting the persistent Socket.IO server reuse a warm pooled WebSocket connection.
  neonConfig.poolQueryViaFetch = !globalForDb.__iplBidWarsPersistentPool;
  if (!globalForDb.__iplBidWarsTransportConfigured) {
    neonConfig.fetchFunction = createBoundedFetch();
    globalForDb.__iplBidWarsTransportConfigured = true;
  }

  if (typeof WebSocket !== 'undefined') {
    neonConfig.webSocketConstructor = WebSocket;
    return;
  }

  // Fallback for Node.js < 22 runtimes lacking a global WebSocket constructor.
  try {
    const req = createRequire(import.meta.url);
    const wsModule = req('ws') as { default?: unknown } | unknown;
    const ctor =
      wsModule && typeof wsModule === 'object' && 'default' in wsModule
        ? (wsModule as { default: unknown }).default
        : wsModule;
    if (ctor) {
      neonConfig.webSocketConstructor = ctor as typeof WebSocket;
    }
  } catch {
    // No fallback WebSocket constructor available; Neon fetch queries still work.
  }
}

/**
 * Switches Neon Pool transport to persistent WebSocket pooling for long-running
 * server processes (e.g. `server/index.ts`), avoiding per-query HTTP round-trip
 * overhead while preserving automatic pool reset on transient socket errors.
 */
export function configurePersistentDbPool(): void {
  globalForDb.__iplBidWarsPersistentPool = true;
  neonConfig.poolQueryViaFetch = false;
  resetDbPool();
}

/**
 * Resets the cached Neon Pool so the next query establishes a fresh WebSocket/HTTP transport.
 */
export function resetDbPool(): void {
  if (globalForDb.__iplBidWarsPool) {
    const stalePool = globalForDb.__iplBidWarsPool;
    globalForDb.__iplBidWarsPool = undefined;
    globalForDb.__iplBidWarsPoolUrl = undefined;
    globalForDb.__iplBidWarsDb = undefined;
    // Defer closing the replaced pool so concurrent in-flight transactions do not
    // fail with "Cannot use a pool after calling end on the pool".
    const drainTimer = setTimeout(() => {
      void stalePool.end().catch(() => {});
    }, 15_000);
    drainTimer.unref?.();
  }
}

/**
 * Allows automated tests to inject an isolated PostgreSQL (e.g. PGlite) Drizzle instance.
 */
export function setTestDatabase(db: AppDatabase | null): void {
  globalForDb.__iplBidWarsTestDb = db;
}

export function getDb(): AppDatabase {
  if (globalForDb.__iplBidWarsTestDb) {
    return globalForDb.__iplBidWarsTestDb;
  }

  const connectionString = getNeonPostgresUrl();

  if (globalForDb.__iplBidWarsDb && globalForDb.__iplBidWarsPoolUrl === connectionString) {
    return globalForDb.__iplBidWarsDb;
  }

  if (globalForDb.__iplBidWarsPool && globalForDb.__iplBidWarsPoolUrl !== connectionString) {
    void globalForDb.__iplBidWarsPool.end().catch(() => {});
    globalForDb.__iplBidWarsPool = undefined;
    globalForDb.__iplBidWarsDb = undefined;
  }

  configureNeonTransport();

  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: globalForDb.__iplBidWarsPersistentPool ? 30_000 : 5_000,
    connectionTimeoutMillis: DB_CONNECTION_TIMEOUT_MS,
    allowExitOnIdle: true,
  });
  pool.on('connect', (client: { on: (event: string, listener: (err: unknown) => void) => unknown }) => {
    client.on('error', (err: unknown) => {
      console.warn(
        '[db] Neon client connection error (will reset/retry):',
        err instanceof Error ? err.message : 'Connection error'
      );
    });
  });
  pool.on('error', (err: unknown) => {
    console.error(
      '[db] Unexpected Neon pool error:',
      err instanceof Error ? err.message : 'Database connection error'
    );
    if (globalForDb.__iplBidWarsPool === pool) {
      globalForDb.__iplBidWarsPool = undefined;
      globalForDb.__iplBidWarsPoolUrl = undefined;
      globalForDb.__iplBidWarsDb = undefined;
      void pool.end().catch(() => {});
    }
  });

  const db = drizzle(pool, { schema });

  globalForDb.__iplBidWarsPool = pool;
  globalForDb.__iplBidWarsPoolUrl = connectionString;
  globalForDb.__iplBidWarsDb = db;

  return db;
}

/**
 * Runs a database operation with bounded exponential backoff, jitter, and
 * singleflight compute wake-up on transient cold-start / connection failures.
 */
export async function runDbOperationWithMeta<T>(
  operation: (db: AppDatabase, attempt: number) => Promise<T>,
  options?: DbRetryOptions
): Promise<{ result: T; attempts: number; recoveredFromTransient: boolean }> {
  // Resolve & validate DATABASE_URL upfront so invalid URIs fail immediately without retries
  getDb();

  return withDbRetry(
    (attempt) => operation(getDb(), attempt),
    {
      ...options,
      onRetry: (info) => {
        if (
          !globalForDb.__iplBidWarsTestDb &&
          (info.classification.isWebSocketErrorEvent ||
            info.classification.pgCode === '57P01' ||
            info.classification.pgCode === '08006' ||
            info.classification.pgCode === '08003' ||
            info.classification.sanitizedDetail
              .toLowerCase()
              .includes('not queryable') ||
            info.classification.sanitizedDetail
              .toLowerCase()
              .includes('connection terminated'))
        ) {
          resetDbPool();
        }
        options?.onRetry?.(info);
      },
      wakeProbeFn: async () => {
        const db = getDb();
        await db.execute(sql`SELECT 1`);
      },
    }
  );
}

export async function runDbOperation<T>(
  operation: (db: AppDatabase, attempt: number) => Promise<T>,
  options?: DbRetryOptions
): Promise<T> {
  const { result } = await runDbOperationWithMeta(operation, options);
  return result;
}

export { schema };
