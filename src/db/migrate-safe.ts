import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Pool, neonConfig } from '@neondatabase/serverless';
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { migrate } from 'drizzle-orm/neon-serverless/migrator';
import * as schema from './schema';
import { backfillExistingPlayerValuations } from './backfill-player-valuations';
import { getNeonPostgresUnpooledUrl } from '@/lib/neon-env';
import { withDbRetry } from '@/lib/db/resilience';
import {
  invalidateDatabaseReadinessCache,
  runDatabaseDiagnostics,
} from '@/lib/services/db-readiness';

for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(fullPath);
  }
}

function configureWebSocket(): void {
  if (typeof WebSocket !== 'undefined') {
    neonConfig.webSocketConstructor = WebSocket;
    return;
  }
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
    // WebSocket fallback optional in Node 22+
  }
}

/**
 * Retry-safe, non-destructive migration runner using the direct (unpooled) Neon endpoint.
 * 1. Validates DATABASE_URL_UNPOOLED (direct connection required for DDL/migrations).
 * 2. Wakes Neon compute gracefully if suspended from scale-to-zero.
 * 3. Applies pending Drizzle migrations idempotently.
 * 4. Runs idempotent player valuation backfill if existing rows lack calibrated values.
 * 5. Verifies final schema + migration + player pool readiness before exiting 0.
 */
async function main(): Promise<void> {
  const unpooledUrl = getNeonPostgresUnpooledUrl();
  configureWebSocket();

  const pool = new Pool({
    connectionString: unpooledUrl,
    max: 2,
    connectionTimeoutMillis: 15_000,
    idleTimeoutMillis: 5_000,
    allowExitOnIdle: true,
  });

  try {
    const db = drizzle(pool, { schema });

    await withDbRetry(() => db.execute(sql`SELECT 1`), {
      operationName: 'migrate-wake-probe',
      maxAttempts: 4,
    });

    await migrate(db, {
      migrationsFolder: path.resolve(process.cwd(), 'drizzle'),
    });

    const backfillSummary = await backfillExistingPlayerValuations(db, {
      dryRun: false,
    });
    console.log(
      '[db:migrate:safe] Valuation backfill summary:',
      JSON.stringify(backfillSummary)
    );

    invalidateDatabaseReadinessCache();
    const diag = await runDatabaseDiagnostics();
    console.log(
      '[db:migrate:safe] Post-migration diagnostics:',
      JSON.stringify({
        ok: diag.ok,
        diagnosticStatus: diag.diagnosticStatus,
        migrations: diag.migrations,
        playersCount: diag.readiness?.playersCount ?? 0,
        message: diag.message,
      })
    );

    if (!diag.ok || diag.diagnosticStatus !== 'READY') {
      process.exitCode = 1;
    }
  } finally {
    await pool.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error(
    '[db:migrate:safe] Migration failed:',
    err instanceof Error ? err.message : 'Unknown error'
  );
  process.exit(1);
});
