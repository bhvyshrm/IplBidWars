import { sql } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { getDb, type AppDatabase } from '@/db';
import {
  auctionActivityLog,
  auctionBids,
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
  auctionSetOrders,
  gameplayEvents,
  participants,
  players,
  rooms,
  unsoldPlayersLog,
  userFeedback,
} from '@/db/schema';
import { getSetMeta, MAIN_SET_CODES } from '@/lib/auction-rules';

export type DatabaseReadinessCode =
  | 'READY'
  | 'DB_NOT_CONFIGURED'
  | 'DB_CONNECTION_FAILED'
  | 'DB_SCHEMA_OUTDATED'
  | 'PLAYER_POOL_EMPTY'
  | 'PLAYER_POOL_INCOMPLETE';

export interface MissingColumnSpec {
  table: string;
  column: string;
}

export interface DatabaseReadinessReport {
  ok: boolean;
  status: 'healthy' | 'degraded';
  readinessCode: DatabaseReadinessCode;
  database: 'connected' | 'unreachable';
  dbLatencyMs: number;
  schemaReady: boolean;
  playerPoolReady: boolean;
  missingTables: string[];
  missingColumns: MissingColumnSpec[];
  appliedMigrationsCount: number | null;
  playersCount: number;
  availablePlayersCount: number;
  expectedMainPoolTotal: 300;
  setCounts: Record<string, number>;
  setOPrePopulatedCount: number;
  missingOrIncompleteSets: {
    setCode: string;
    expected: number;
    actual: number;
  }[];
  message: string;
}

const REQUIRED_SCHEMA_TABLES: readonly PgTable[] = [
  rooms,
  participants,
  players,
  auctionSessions,
  auctionPlayers,
  auctionFranchiseStates,
  auctionBids,
  unsoldPlayersLog,
  auctionSetOrders,
  auctionActivityLog,
  gameplayEvents,
  userFeedback,
];

function getRequiredTableColumns(): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const table of REQUIRED_SCHEMA_TABLES) {
    const cfg = getTableConfig(table);
    map.set(
      cfg.name,
      cfg.columns.map((c) => c.name)
    );
  }
  return map;
}

function classifyConnectionError(err: unknown): {
  code: 'DB_NOT_CONFIGURED' | 'DB_CONNECTION_FAILED';
  message: string;
} {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
      ? String((err as { message?: unknown }).message ?? '')
      : '';
  if (msg.toLowerCase().includes('database_url environment variable is not set')) {
    return {
      code: 'DB_NOT_CONFIGURED',
      message:
        'Database is not configured on the server (DATABASE_URL is missing). Configure Neon PostgreSQL, run migrations, and seed the player pool.',
    };
  }
  return {
    code: 'DB_CONNECTION_FAILED',
    message:
      'Unable to connect to the Neon PostgreSQL database. Check database connectivity and try again.',
  };
}

/**
 * Verifies database connectivity, every required Drizzle table/column in `public`,
 * migration metadata (if present), and the 300-player auction catalog without exposing credentials.
 */
export async function validateDatabaseReadiness(
  dbOverride?: AppDatabase
): Promise<DatabaseReadinessReport> {
  const start = performance.now();
  let db: AppDatabase;

  try {
    db = dbOverride ?? getDb();
    await db.execute(sql`SELECT 1`);
  } catch (err) {
    const classified = classifyConnectionError(err);
    console.error(
      `[readiness] Database check failed (${classified.code}):`,
      err instanceof Error ? err.message : 'Database unreachable'
    );
    return {
      ok: false,
      status: 'degraded',
      readinessCode: classified.code,
      database: 'unreachable',
      dbLatencyMs: Number((performance.now() - start).toFixed(2)),
      schemaReady: false,
      playerPoolReady: false,
      missingTables: [],
      missingColumns: [],
      appliedMigrationsCount: null,
      playersCount: 0,
      availablePlayersCount: 0,
      expectedMainPoolTotal: 300,
      setCounts: {},
      setOPrePopulatedCount: 0,
      missingOrIncompleteSets: [],
      message: classified.message,
    };
  }

  try {
    const colResult = await db.execute(sql`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public'
    `);

    const existingByTable = new Map<string, Set<string>>();
    for (const row of (colResult.rows ?? []) as Array<{
      table_name?: unknown;
      column_name?: unknown;
    }>) {
      const tableName =
        typeof row.table_name === 'string' ? row.table_name : null;
      const columnName =
        typeof row.column_name === 'string' ? row.column_name : null;
      if (!tableName || !columnName) continue;
      let cols = existingByTable.get(tableName);
      if (!cols) {
        cols = new Set<string>();
        existingByTable.set(tableName, cols);
      }
      cols.add(columnName);
    }

    const required = getRequiredTableColumns();
    const missingTables: string[] = [];
    const missingColumns: MissingColumnSpec[] = [];

    for (const [tableName, requiredCols] of required.entries()) {
      const existingCols = existingByTable.get(tableName);
      if (!existingCols) {
        missingTables.push(tableName);
        continue;
      }
      for (const col of requiredCols) {
        if (!existingCols.has(col)) {
          missingColumns.push({ table: tableName, column: col });
        }
      }
    }

    let appliedMigrationsCount: number | null = null;
    try {
      const regRes = await db.execute(
        sql`SELECT to_regclass('drizzle.__drizzle_migrations') AS reg`
      );
      const regRow = (regRes.rows?.[0] ?? null) as { reg?: unknown } | null;
      if (regRow?.reg) {
        const migCountRes = await db.execute(
          sql`SELECT count(*)::int AS total FROM drizzle.__drizzle_migrations`
        );
        const countRow = (migCountRes.rows?.[0] ?? null) as {
          total?: unknown;
        } | null;
        if (countRow && countRow.total !== undefined && countRow.total !== null) {
          appliedMigrationsCount = Number(countRow.total);
        }
      }
    } catch {
      appliedMigrationsCount = null;
    }

    const schemaReady =
      missingTables.length === 0 && missingColumns.length === 0;

    let playersCount = 0;
    let availablePlayersCount = 0;
    const setCounts: Record<string, number> = {};

    const playersCols = existingByTable.get('players');
    const canQueryPlayersPool =
      playersCols &&
      playersCols.has('set_code') &&
      playersCols.has('is_available');

    if (canQueryPlayersPool) {
      const setRowsRes = await db.execute(sql`
        SELECT
          UPPER(set_code) AS set_code,
          count(*)::int AS total,
          count(*) FILTER (WHERE is_available = true)::int AS available
        FROM players
        GROUP BY UPPER(set_code)
      `);

      for (const row of (setRowsRes.rows ?? []) as Array<{
        set_code?: unknown;
        total?: unknown;
        available?: unknown;
      }>) {
        const code = typeof row.set_code === 'string' ? row.set_code : '';
        const total = Number(row.total ?? 0);
        const available = Number(row.available ?? 0);
        if (code) {
          setCounts[code] = (setCounts[code] ?? 0) + total;
        }
        playersCount += total;
        availablePlayersCount += available;
      }
    }

    const setOPrePopulatedCount = setCounts['O'] ?? 0;
    const missingOrIncompleteSets: {
      setCode: string;
      expected: number;
      actual: number;
    }[] = [];

    for (const code of MAIN_SET_CODES) {
      const meta = getSetMeta(code);
      const expected = meta?.requiredCount ?? 0;
      const actual = setCounts[code] ?? 0;
      if (actual < expected) {
        missingOrIncompleteSets.push({ setCode: code, expected, actual });
      }
    }

    const latencyMs = Number((performance.now() - start).toFixed(2));

    if (!schemaReady) {
      console.error(
        `[readiness] Database schema incomplete: missingTables=[${missingTables.join(
          ','
        )}] missingColumns=[${missingColumns
          .map((c) => `${c.table}.${c.column}`)
          .join(',')}] appliedMigrations=${appliedMigrationsCount ?? 'unknown'}`
      );
      return {
        ok: false,
        status: 'degraded',
        readinessCode: 'DB_SCHEMA_OUTDATED',
        database: 'connected',
        dbLatencyMs: latencyMs,
        schemaReady: false,
        playerPoolReady: false,
        missingTables,
        missingColumns,
        appliedMigrationsCount,
        playersCount,
        availablePlayersCount,
        expectedMainPoolTotal: 300,
        setCounts,
        setOPrePopulatedCount,
        missingOrIncompleteSets,
        message:
          'Database schema is missing required tables or columns. Run database migrations and seed the player pool.',
      };
    }

    if (playersCount === 0) {
      console.warn(
        '[readiness] Database schema is valid, but players table is empty (0 rows). Run npm run db:seed.'
      );
      return {
        ok: false,
        status: 'degraded',
        readinessCode: 'PLAYER_POOL_EMPTY',
        database: 'connected',
        dbLatencyMs: latencyMs,
        schemaReady: true,
        playerPoolReady: false,
        missingTables: [],
        missingColumns: [],
        appliedMigrationsCount,
        playersCount: 0,
        availablePlayersCount: 0,
        expectedMainPoolTotal: 300,
        setCounts,
        setOPrePopulatedCount,
        missingOrIncompleteSets,
        message:
          'Database schema is ready, but the player pool is empty. Seed the 300-player catalog before starting auctions.',
      };
    }

    if (missingOrIncompleteSets.length > 0 || availablePlayersCount < 300) {
      console.warn(
        `[readiness] Player pool incomplete: total=${playersCount} available=${availablePlayersCount} incompleteSets=${JSON.stringify(
          missingOrIncompleteSets
        )}`
      );
      return {
        ok: false,
        status: 'degraded',
        readinessCode: 'PLAYER_POOL_INCOMPLETE',
        database: 'connected',
        dbLatencyMs: latencyMs,
        schemaReady: true,
        playerPoolReady: false,
        missingTables: [],
        missingColumns: [],
        appliedMigrationsCount,
        playersCount,
        availablePlayersCount,
        expectedMainPoolTotal: 300,
        setCounts,
        setOPrePopulatedCount,
        missingOrIncompleteSets,
        message:
          'Database schema is ready, but the 300-player catalog is incomplete. Run the player seed script.',
      };
    }

    return {
      ok: true,
      status: 'healthy',
      readinessCode: 'READY',
      database: 'connected',
      dbLatencyMs: latencyMs,
      schemaReady: true,
      playerPoolReady: true,
      missingTables: [],
      missingColumns: [],
      appliedMigrationsCount,
      playersCount,
      availablePlayersCount,
      expectedMainPoolTotal: 300,
      setCounts,
      setOPrePopulatedCount,
      missingOrIncompleteSets: [],
      message: 'Database schema and 300-player catalog are ready.',
    };
  } catch (err) {
    console.error(
      '[readiness] Readiness inspection failed:',
      err instanceof Error ? err.message : 'Unexpected database error'
    );
    return {
      ok: false,
      status: 'degraded',
      readinessCode: 'DB_CONNECTION_FAILED',
      database: 'unreachable',
      dbLatencyMs: Number((performance.now() - start).toFixed(2)),
      schemaReady: false,
      playerPoolReady: false,
      missingTables: [],
      missingColumns: [],
      appliedMigrationsCount: null,
      playersCount: 0,
      availablePlayersCount: 0,
      expectedMainPoolTotal: 300,
      setCounts: {},
      setOPrePopulatedCount: 0,
      missingOrIncompleteSets: [],
      message:
        'Unable to verify database readiness against Neon PostgreSQL. Check connectivity and migrations.',
    };
  }
}
