import { createRequire } from 'node:module';
import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import * as schema from './schema';

export type AppDatabase = NeonDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __iplBidWarsPool?: Pool;
  __iplBidWarsPoolUrl?: string;
  __iplBidWarsDb?: AppDatabase;
  __iplBidWarsTestDb?: AppDatabase | null;
};

function configureNeonTransport(): void {
  // Route single non-transactional queries via stateless HTTP fetch so read endpoints
  // avoid WebSocket setup overhead or stale frozen-container sockets in serverless.
  neonConfig.poolQueryViaFetch = true;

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
 * Allows automated tests to inject an isolated PostgreSQL (e.g. PGlite) Drizzle instance.
 */
export function setTestDatabase(db: AppDatabase | null): void {
  globalForDb.__iplBidWarsTestDb = db;
}

export function getDb(): AppDatabase {
  if (globalForDb.__iplBidWarsTestDb) {
    return globalForDb.__iplBidWarsTestDb;
  }

  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL environment variable is not set. Configure your Neon PostgreSQL connection string.'
    );
  }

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
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
    allowExitOnIdle: true,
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

export { schema };
