import { sql } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { getDb, type AppDatabase } from '@/db';
import {
  auctionActivityLog,
  auctionBids,
  auctionFranchiseStates,
  auctionPlayerStatusEnum,
  auctionPlayers,
  auctionSessionStatusEnum,
  auctionSessions,
  auctionSetOrders,
  gameplayEvents,
  participants,
  playerRoleEnum,
  players,
  roomStatusEnum,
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

export interface MissingEnumSpec {
  enumName: string;
  missingValues: string[];
}

export interface MissingObjectSpec {
  table: string;
  name: string;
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
  missingEnums: MissingEnumSpec[];
  missingRelationships: MissingObjectSpec[];
  missingIndexes: MissingObjectSpec[];
  missingConstraints: MissingObjectSpec[];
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

const REQUIRED_ENUMS = [
  roomStatusEnum,
  playerRoleEnum,
  auctionSessionStatusEnum,
  auctionPlayerStatusEnum,
] as const;

const PG_IDENTIFIER_MAX_LEN = 63;

function truncatePgIdentifier(name: string): string {
  return name.slice(0, PG_IDENTIFIER_MAX_LEN);
}

interface RequiredTableSpec {
  columns: string[];
  foreignKeys: string[];
  indexes: string[];
  checks: string[];
}

function getRequiredSchemaSpec(): Map<string, RequiredTableSpec> {
  const map = new Map<string, RequiredTableSpec>();
  for (const table of REQUIRED_SCHEMA_TABLES) {
    const cfg = getTableConfig(table);
    map.set(cfg.name, {
      columns: cfg.columns.map((c) => c.name),
      foreignKeys: cfg.foreignKeys.map((fk) => fk.getName()),
      indexes: cfg.indexes
        .map((idx) => idx.config.name)
        .filter((n): n is string => Boolean(n)),
      checks: cfg.checks.map((chk) => chk.name),
    });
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
      missingEnums: [],
      missingRelationships: [],
      missingIndexes: [],
      missingConstraints: [],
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
    const [colResult, constraintResult, indexResult, enumResult] =
      await Promise.all([
        db.execute(sql`
          SELECT table_name, column_name
          FROM information_schema.columns
          WHERE table_schema = 'public'
        `),
        db.execute(sql`
          SELECT
            c.conname AS constraint_name,
            c.contype AS constraint_type,
            rel.relname AS table_name
          FROM pg_constraint c
          JOIN pg_class rel ON rel.oid = c.conrelid
          JOIN pg_namespace n ON n.oid = rel.relnamespace
          WHERE n.nspname = 'public'
            AND c.contype IN ('f', 'c')
        `),
        db.execute(sql`
          SELECT tablename AS table_name, indexname AS index_name
          FROM pg_indexes
          WHERE schemaname = 'public'
        `),
        db.execute(sql`
          SELECT t.typname AS enum_name, e.enumlabel AS enum_label
          FROM pg_type t
          JOIN pg_namespace n ON n.oid = t.typnamespace
          JOIN pg_enum e ON e.enumtypid = t.oid
          WHERE n.nspname = 'public'
        `),
      ]);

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

    const existingFksByTable = new Map<string, Set<string>>();
    const existingChecksByTable = new Map<string, Set<string>>();
    for (const row of (constraintResult.rows ?? []) as Array<{
      constraint_name?: unknown;
      constraint_type?: unknown;
      table_name?: unknown;
    }>) {
      const tableName =
        typeof row.table_name === 'string' ? row.table_name : null;
      const conName =
        typeof row.constraint_name === 'string' ? row.constraint_name : null;
      const conType =
        typeof row.constraint_type === 'string' ? row.constraint_type : null;
      if (!tableName || !conName) continue;
      const targetMap =
        conType === 'f' ? existingFksByTable : existingChecksByTable;
      let set = targetMap.get(tableName);
      if (!set) {
        set = new Set<string>();
        targetMap.set(tableName, set);
      }
      set.add(conName);
    }

    const existingIndexesByTable = new Map<string, Set<string>>();
    for (const row of (indexResult.rows ?? []) as Array<{
      table_name?: unknown;
      index_name?: unknown;
    }>) {
      const tableName =
        typeof row.table_name === 'string' ? row.table_name : null;
      const indexName =
        typeof row.index_name === 'string' ? row.index_name : null;
      if (!tableName || !indexName) continue;
      let set = existingIndexesByTable.get(tableName);
      if (!set) {
        set = new Set<string>();
        existingIndexesByTable.set(tableName, set);
      }
      set.add(indexName);
    }

    const existingEnumValues = new Map<string, Set<string>>();
    for (const row of (enumResult.rows ?? []) as Array<{
      enum_name?: unknown;
      enum_label?: unknown;
    }>) {
      const enumName =
        typeof row.enum_name === 'string' ? row.enum_name : null;
      const enumLabel =
        typeof row.enum_label === 'string' ? row.enum_label : null;
      if (!enumName || !enumLabel) continue;
      let set = existingEnumValues.get(enumName);
      if (!set) {
        set = new Set<string>();
        existingEnumValues.set(enumName, set);
      }
      set.add(enumLabel);
    }

    const required = getRequiredSchemaSpec();
    const missingTables: string[] = [];
    const missingColumns: MissingColumnSpec[] = [];
    const missingEnums: MissingEnumSpec[] = [];
    const missingRelationships: MissingObjectSpec[] = [];
    const missingIndexes: MissingObjectSpec[] = [];
    const missingConstraints: MissingObjectSpec[] = [];

    for (const [tableName, spec] of required.entries()) {
      const existingCols = existingByTable.get(tableName);
      if (!existingCols) {
        missingTables.push(tableName);
        continue;
      }
      for (const col of spec.columns) {
        if (!existingCols.has(col)) {
          missingColumns.push({ table: tableName, column: col });
        }
      }
      const existingFks = existingFksByTable.get(tableName) ?? new Set<string>();
      for (const fkName of spec.foreignKeys) {
        if (!existingFks.has(truncatePgIdentifier(fkName))) {
          missingRelationships.push({ table: tableName, name: fkName });
        }
      }
      const existingIdxs =
        existingIndexesByTable.get(tableName) ?? new Set<string>();
      for (const idxName of spec.indexes) {
        if (!existingIdxs.has(truncatePgIdentifier(idxName))) {
          missingIndexes.push({ table: tableName, name: idxName });
        }
      }
      const existingChecks =
        existingChecksByTable.get(tableName) ?? new Set<string>();
      for (const chkName of spec.checks) {
        if (!existingChecks.has(truncatePgIdentifier(chkName))) {
          missingConstraints.push({ table: tableName, name: chkName });
        }
      }
    }

    for (const pgEnumDef of REQUIRED_ENUMS) {
      const actualValues = existingEnumValues.get(pgEnumDef.enumName);
      const missingVals = actualValues
        ? pgEnumDef.enumValues.filter((v) => !actualValues.has(v))
        : [...pgEnumDef.enumValues];
      if (missingVals.length > 0) {
        missingEnums.push({
          enumName: pgEnumDef.enumName,
          missingValues: missingVals,
        });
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
      missingTables.length === 0 &&
      missingColumns.length === 0 &&
      missingEnums.length === 0 &&
      missingRelationships.length === 0 &&
      missingIndexes.length === 0 &&
      missingConstraints.length === 0;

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
          .join(',')}] missingEnums=[${missingEnums
          .map((e) => `${e.enumName}(${e.missingValues.join('|')})`)
          .join(',')}] missingRelationships=[${missingRelationships
          .map((r) => `${r.table}.${r.name}`)
          .join(',')}] missingIndexes=[${missingIndexes
          .map((i) => `${i.table}.${i.name}`)
          .join(',')}] missingConstraints=[${missingConstraints
          .map((c) => `${c.table}.${c.name}`)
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
        missingEnums,
        missingRelationships,
        missingIndexes,
        missingConstraints,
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
        missingEnums: [],
        missingRelationships: [],
        missingIndexes: [],
        missingConstraints: [],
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
        missingEnums: [],
        missingRelationships: [],
        missingIndexes: [],
        missingConstraints: [],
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
      missingEnums: [],
      missingRelationships: [],
      missingIndexes: [],
      missingConstraints: [],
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
      missingEnums: [],
      missingRelationships: [],
      missingIndexes: [],
      missingConstraints: [],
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
