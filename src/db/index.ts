import { Pool, neonConfig } from '@neondatabase/serverless';
import { drizzle, type NeonDatabase } from 'drizzle-orm/neon-serverless';
import * as schema from './schema';

export type AppDatabase = NeonDatabase<typeof schema>;

const globalForDb = globalThis as unknown as {
  __iplBidWarsPool?: Pool;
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

  if (globalForDb.__iplBidWarsDb) {
    return globalForDb.__iplBidWarsDb;
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL environment variable is not set. Configure your Neon PostgreSQL connection string.'
    );
  }

  if (typeof WebSocket !== 'undefined') {
    neonConfig.webSocketConstructor = WebSocket;
  }

  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });

  globalForDb.__iplBidWarsPool = pool;
  globalForDb.__iplBidWarsDb = db;

  return db;
}

export { schema };
