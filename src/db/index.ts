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

  if (typeof WebSocket !== 'undefined') {
    neonConfig.webSocketConstructor = WebSocket;
  }

  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 10_000,
  });
  pool.on('error', (err: unknown) => {
    console.error(
      '[db] Unexpected Neon pool error:',
      err instanceof Error ? err.message : 'Database connection error'
    );
  });

  const db = drizzle(pool, { schema });

  globalForDb.__iplBidWarsPool = pool;
  globalForDb.__iplBidWarsPoolUrl = connectionString;
  globalForDb.__iplBidWarsDb = db;

  return db;
}

export { schema };
