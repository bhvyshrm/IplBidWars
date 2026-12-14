import fs from 'node:fs';
import path from 'node:path';
import { sql } from 'drizzle-orm';
import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { getDb, type AppDatabase } from '@/db';
import {
  isDbComputeWakingNow,
  resolveHealthStatusFromError,
  sanitizeDbErrorMessage,
  wakeDbComputeOnce,
  withDbRetry,
  type DbHealthStatus,
  type DbRetryOptions,
} from '@/lib/db/resilience';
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
import {
  getNeonBranchMetadata,
  inspectPostgresUrl,
  validateDatabaseEnvironment,
  type DatabaseEnvironmentValidation,
  type PostgresEndpointMode,
} from '@/lib/neon-env';

export type DatabaseReadinessCode =
  | 'READY'
  | 'DB_NOT_CONFIGURED'
  | 'DB_CONNECTION_FAILED'
  | 'DB_SCHEMA_OUTDATED'
  | 'PLAYER_POOL_EMPTY'
  | 'PLAYER_POOL_INCOMPLETE';

export type DatabaseDiagnosticCategory =
  | 'READY'
  | 'DB_NOT_CONFIGURED'
  | 'DB_CONNECTION_FAILED'
  | 'MISSING_REQUIRED_TABLE'
  | 'MISSING_REQUIRED_COLUMN'
  | 'MIGRATION_PENDING'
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

export interface DatabaseIdentity {
  databaseName: string | null;
  schemaName: string | null;
  endpointMode: PostgresEndpointMode;
  neonBranch: string | null;
}

export interface DatabaseReadinessReport {
  ok: boolean;
  status: 'healthy' | 'degraded';
  dbStatus: DbHealthStatus;
  retryable: boolean;
  coldStartRecovered: boolean;
  retryAttempts: number;
  readinessCode: DatabaseReadinessCode;
  diagnosticCategory: DatabaseDiagnosticCategory;
  database: 'connected' | 'unreachable';
  dbLatencyMs: number;
  schemaReady: boolean;
  migrationReady: boolean | null;
  playerPoolReady: boolean;
  databaseIdentity: DatabaseIdentity;
  missingTables: string[];
  missingColumns: MissingColumnSpec[];
  missingEnums: MissingEnumSpec[];
  missingRelationships: MissingObjectSpec[];
  missingIndexes: MissingObjectSpec[];
  missingConstraints: MissingObjectSpec[];
  appliedMigrationsCount: number | null;
  expectedMigrationsCount: number | null;
  pendingMigrationsCount: number | null;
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
  cached: boolean;
  checkedAt: string;
  message: string;
}

export interface ValidateDatabaseReadinessOptions {
  forceRefresh?: boolean;
  retryOptions?: DbRetryOptions;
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

const READY_CACHE_TTL_MS = 60_000;
const DEGRADED_CACHE_TTL_MS = 5_000;

let cachedExpectedMigrationsCount: number | null | undefined;
let readinessCache: {
  report: DatabaseReadinessReport;
  expiresAtMs: number;
} | null = null;
let inFlightReadinessPromise: Promise<DatabaseReadinessReport> | null = null;

export function invalidateDatabaseReadinessCache(): void {
  readinessCache = null;
  inFlightReadinessPromise = null;
}

function getExpectedMigrationsCount(): number | null {
  if (cachedExpectedMigrationsCount !== undefined) {
    return cachedExpectedMigrationsCount;
  }
  try {
    const journalPath = path.resolve(process.cwd(), 'drizzle/meta/_journal.json');
    if (!fs.existsSync(journalPath)) {
      cachedExpectedMigrationsCount = null;
      return null;
    }
    const raw = JSON.parse(fs.readFileSync(journalPath, 'utf8')) as {
      entries?: unknown[];
    };
    cachedExpectedMigrationsCount = Array.isArray(raw.entries)
      ? raw.entries.length
      : null;
  } catch {
    cachedExpectedMigrationsCount = null;
  }
  return cachedExpectedMigrationsCount;
}

function classifyConnectionError(err: unknown): {
  code: 'DB_NOT_CONFIGURED' | 'DB_CONNECTION_FAILED';
  category: 'DB_NOT_CONFIGURED' | 'DB_CONNECTION_FAILED';
  dbStatus: DbHealthStatus;
  retryable: boolean;
  message: string;
  sanitizedDetail: string;
} {
  const resolved = resolveHealthStatusFromError(err, {
    wakeInProgress: isDbComputeWakingNow(),
  });
  const details = resolved.classification;
  const sanitizedDetail = sanitizeDbErrorMessage(details.sanitizedDetail);
  const combinedLower = `${details.message} ${details.causeMessage}`.toLowerCase();

  if (resolved.dbStatus === 'DATABASE_URL_INVALID') {
    const isMissing =
      details.pgCode === 'DATABASE_URL_MISSING' ||
      combinedLower.includes('database_url environment variable is not set');
    return {
      code: 'DB_NOT_CONFIGURED',
      category: 'DB_NOT_CONFIGURED',
      dbStatus: 'DATABASE_URL_INVALID',
      retryable: false,
      message: isMissing
        ? 'Database connection is not configured (DATABASE_URL is missing). Configure Neon PostgreSQL, run migrations, and seed the player pool.'
        : 'Database connection string is invalid (DATABASE_URL failed URI validation). Verify Vercel environment variables contain a clean postgresql:// URI without quotes or prefixes.',
      sanitizedDetail,
    };
  }

  if (resolved.dbStatus === 'DB_QUOTA_EXCEEDED') {
    return {
      code: 'DB_CONNECTION_FAILED',
      category: 'DB_CONNECTION_FAILED',
      dbStatus: 'DB_QUOTA_EXCEEDED',
      retryable: false,
      message:
        'Neon PostgreSQL compute or transfer quota has been exceeded. Check Neon Console project usage and quotas.',
      sanitizedDetail,
    };
  }

  if (resolved.dbStatus === 'DB_COMPUTE_WAKING') {
    return {
      code: 'DB_CONNECTION_FAILED',
      category: 'DB_CONNECTION_FAILED',
      dbStatus: 'DB_COMPUTE_WAKING',
      retryable: true,
      message:
        'Neon PostgreSQL compute is waking from idle scale-to-zero. Retrying automatically shortly.',
      sanitizedDetail,
    };
  }

  return {
    code: 'DB_CONNECTION_FAILED',
    category: 'DB_CONNECTION_FAILED',
    dbStatus: 'DB_CONNECTION_FAILED',
    retryable: resolved.retryable,
    message:
      'Database connection unavailable. Unable to reach Neon PostgreSQL; verify connectivity and retry.',
    sanitizedDetail,
  };
}

function buildSchemaFailureDiagnostics(params: {
  missingTables: string[];
  missingColumns: MissingColumnSpec[];
  missingEnums: MissingEnumSpec[];
  missingRelationships: MissingObjectSpec[];
  missingIndexes: MissingObjectSpec[];
  missingConstraints: MissingObjectSpec[];
  pendingMigrationsCount: number | null;
}): {
  diagnosticCategory: DatabaseDiagnosticCategory;
  message: string;
} {
  const {
    missingTables,
    missingColumns,
    missingEnums,
    missingRelationships,
    missingIndexes,
    missingConstraints,
    pendingMigrationsCount,
  } = params;

  if (missingTables.length > 0) {
    const preview = missingTables.slice(0, 5).join(', ');
    const suffix = missingTables.length > 5 ? `, +${missingTables.length - 5} more` : '';
    return {
      diagnosticCategory: 'MISSING_REQUIRED_TABLE',
      message: `Missing ${missingTables.length} required database table${
        missingTables.length === 1 ? '' : 's'
      } (${preview}${suffix}). Run database migrations (npm run db:migrate) and seed the player catalog.`,
    };
  }

  if (missingColumns.length > 0) {
    const preview = missingColumns
      .slice(0, 4)
      .map((c) => `${c.table}.${c.column}`)
      .join(', ');
    const suffix =
      missingColumns.length > 4 ? `, +${missingColumns.length - 4} more` : '';
    return {
      diagnosticCategory: 'MISSING_REQUIRED_COLUMN',
      message: `Missing ${missingColumns.length} required column${
        missingColumns.length === 1 ? '' : 's'
      } (${preview}${suffix}). Run pending database migrations (npm run db:migrate).`,
    };
  }

  const missingDetailParts: string[] = [];
  if (typeof pendingMigrationsCount === 'number' && pendingMigrationsCount > 0) {
    missingDetailParts.push(`${pendingMigrationsCount} migration(s) pending`);
  }
  if (missingEnums.length > 0) {
    missingDetailParts.push(
      `enums: ${missingEnums.map((e) => e.enumName).join(', ')}`
    );
  }
  if (missingRelationships.length > 0) {
    missingDetailParts.push(`${missingRelationships.length} foreign key(s)`);
  }
  if (missingIndexes.length > 0) {
    missingDetailParts.push(`${missingIndexes.length} index(es)`);
  }
  if (missingConstraints.length > 0) {
    missingDetailParts.push(`${missingConstraints.length} constraint(s)`);
  }

  return {
    diagnosticCategory: 'MIGRATION_PENDING',
    message: `Database migration pending (${missingDetailParts.join('; ') || 'schema constraints incomplete'}). Run npm run db:migrate.`,
  };
}

/**
 * Verifies database connectivity, every required Drizzle table/column in `public`,
 * migration metadata (if present), and the 300-player auction catalog without exposing credentials.
 * Uses controlled short-TTL caching in non-test environments unless `forceRefresh` is set.
 */
export async function validateDatabaseReadiness(
  dbOverride?: AppDatabase,
  options?: ValidateDatabaseReadinessOptions
): Promise<DatabaseReadinessReport> {
  const canUseCache =
    !dbOverride &&
    !options?.forceRefresh &&
    process.env.NODE_ENV !== 'test';

  if (canUseCache && readinessCache && Date.now() < readinessCache.expiresAtMs) {
    return {
      ...readinessCache.report,
      cached: true,
    };
  }

  if (canUseCache && inFlightReadinessPromise) {
    return inFlightReadinessPromise;
  }

  const runPromise = (async () => {
    const report = await runDatabaseReadinessInspection(
      dbOverride,
      options?.retryOptions
    );
    if (canUseCache) {
      const ttlMs = report.ok ? READY_CACHE_TTL_MS : DEGRADED_CACHE_TTL_MS;
      readinessCache = {
        report,
        expiresAtMs: Date.now() + ttlMs,
      };
    }
    return report;
  })();

  if (canUseCache) {
    inFlightReadinessPromise = runPromise;
  }

  try {
    return await runPromise;
  } finally {
    if (inFlightReadinessPromise === runPromise) {
      inFlightReadinessPromise = null;
    }
  }
}

async function runDatabaseReadinessInspection(
  dbOverride?: AppDatabase,
  retryOptions?: DbRetryOptions
): Promise<DatabaseReadinessReport> {
  const start = performance.now();
  const checkedAt = new Date().toISOString();
  const expectedMigrationsCount = getExpectedMigrationsCount();
  const urlInspection = inspectPostgresUrl(process.env.DATABASE_URL, 'pooled');
  const branchMeta = getNeonBranchMetadata();
  const defaultIdentity: DatabaseIdentity = {
    databaseName: urlInspection.databaseName,
    schemaName: null,
    endpointMode: urlInspection.endpointMode,
    neonBranch: branchMeta.branchName,
  };
  let db: AppDatabase;
  let retryAttempts = 1;
  let coldStartRecovered = false;

  try {
    db = dbOverride ?? getDb();
    const probeResult = await withDbRetry(
      async () => {
        if (dbOverride) {
          await db.execute(sql`SELECT 1`);
          return;
        }
        await wakeDbComputeOnce(async () => {
          await getDb().execute(sql`SELECT 1`);
        });
      },
      {
        operationName: 'health-probe',
        ...retryOptions,
      }
    );
    retryAttempts = probeResult.attempts;
    coldStartRecovered = probeResult.recoveredFromTransient;
  } catch (err) {
    const classified = classifyConnectionError(err);
    console.error(
      `[readiness] Database check failed (${classified.dbStatus}):`,
      classified.sanitizedDetail
    );
    return {
      ok: false,
      status: 'degraded',
      dbStatus: classified.dbStatus,
      retryable: classified.retryable,
      coldStartRecovered: false,
      retryAttempts,
      readinessCode: classified.code,
      diagnosticCategory: classified.category,
      database: 'unreachable',
      dbLatencyMs: Number((performance.now() - start).toFixed(2)),
      schemaReady: false,
      migrationReady: null,
      playerPoolReady: false,
      databaseIdentity: defaultIdentity,
      missingTables: [],
      missingColumns: [],
      missingEnums: [],
      missingRelationships: [],
      missingIndexes: [],
      missingConstraints: [],
      appliedMigrationsCount: null,
      expectedMigrationsCount,
      pendingMigrationsCount: null,
      playersCount: 0,
      availablePlayersCount: 0,
      expectedMainPoolTotal: 300,
      setCounts: {},
      setOPrePopulatedCount: 0,
      missingOrIncompleteSets: [],
      cached: false,
      checkedAt,
      message: classified.message,
    };
  }

  try {
    const [colResult, constraintResult, indexResult, enumResult, identityResult] =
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
        db.execute(sql`
          SELECT
            current_database() AS database_name,
            current_schema() AS schema_name,
            to_regclass('drizzle.__drizzle_migrations') AS migrations_reg
        `),
      ]);

    const identityRow = (identityResult.rows?.[0] ?? null) as {
      database_name?: unknown;
      schema_name?: unknown;
      migrations_reg?: unknown;
    } | null;
    const databaseIdentity: DatabaseIdentity = {
      databaseName:
        typeof identityRow?.database_name === 'string'
          ? identityRow.database_name
          : defaultIdentity.databaseName,
      schemaName:
        typeof identityRow?.schema_name === 'string'
          ? identityRow.schema_name
          : null,
      endpointMode: defaultIdentity.endpointMode,
      neonBranch: defaultIdentity.neonBranch,
    };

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
      if (identityRow?.migrations_reg) {
        const { result: migCountRes } = await withDbRetry(
          () =>
            db.execute(
              sql`SELECT count(*)::int AS total FROM drizzle.__drizzle_migrations`
            ),
          {
            operationName: 'readiness-migrations-count',
            maxAttempts: 2,
            coalesceWake: false,
            ...retryOptions,
          }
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

    const pendingMigrationsCount =
      expectedMigrationsCount !== null && appliedMigrationsCount !== null
        ? Math.max(0, expectedMigrationsCount - appliedMigrationsCount)
        : null;

    const schemaReady =
      missingTables.length === 0 &&
      missingColumns.length === 0 &&
      missingEnums.length === 0 &&
      missingRelationships.length === 0 &&
      missingIndexes.length === 0 &&
      missingConstraints.length === 0;

    const migrationReady =
      pendingMigrationsCount !== null
        ? pendingMigrationsCount === 0 && schemaReady
        : null;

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
      const diag = buildSchemaFailureDiagnostics({
        missingTables,
        missingColumns,
        missingEnums,
        missingRelationships,
        missingIndexes,
        missingConstraints,
        pendingMigrationsCount,
      });
      console.error(
        `[readiness] Database schema incomplete (${diag.diagnosticCategory}): missingTables=[${missingTables.join(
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
        dbStatus: 'DB_SCHEMA_NOT_READY',
        retryable: false,
        coldStartRecovered,
        retryAttempts,
        readinessCode: 'DB_SCHEMA_OUTDATED',
        diagnosticCategory: diag.diagnosticCategory,
        database: 'connected',
        dbLatencyMs: latencyMs,
        schemaReady: false,
        migrationReady,
        playerPoolReady: false,
        databaseIdentity,
        missingTables,
        missingColumns,
        missingEnums,
        missingRelationships,
        missingIndexes,
        missingConstraints,
        appliedMigrationsCount,
        expectedMigrationsCount,
        pendingMigrationsCount,
        playersCount,
        availablePlayersCount,
        expectedMainPoolTotal: 300,
        setCounts,
        setOPrePopulatedCount,
        missingOrIncompleteSets,
        cached: false,
        checkedAt,
        message: diag.message,
      };
    }

    if (playersCount === 0) {
      console.warn(
        '[readiness] Database schema is valid, but players table is empty (0 rows). Run npm run db:seed.'
      );
      return {
        ok: false,
        status: 'degraded',
        dbStatus: 'DB_SCHEMA_NOT_READY',
        retryable: false,
        coldStartRecovered,
        retryAttempts,
        readinessCode: 'PLAYER_POOL_EMPTY',
        diagnosticCategory: 'PLAYER_POOL_EMPTY',
        database: 'connected',
        dbLatencyMs: latencyMs,
        schemaReady: true,
        migrationReady,
        playerPoolReady: false,
        databaseIdentity,
        missingTables: [],
        missingColumns: [],
        missingEnums: [],
        missingRelationships: [],
        missingIndexes: [],
        missingConstraints: [],
        appliedMigrationsCount,
        expectedMigrationsCount,
        pendingMigrationsCount,
        playersCount: 0,
        availablePlayersCount: 0,
        expectedMainPoolTotal: 300,
        setCounts,
        setOPrePopulatedCount,
        missingOrIncompleteSets,
        cached: false,
        checkedAt,
        message:
          'Player catalog empty (0 players). Run npm run db:seed to load the 300-player catalog before starting auctions.',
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
        dbStatus: 'DB_SCHEMA_NOT_READY',
        retryable: false,
        coldStartRecovered,
        retryAttempts,
        readinessCode: 'PLAYER_POOL_INCOMPLETE',
        diagnosticCategory: 'PLAYER_POOL_INCOMPLETE',
        database: 'connected',
        dbLatencyMs: latencyMs,
        schemaReady: true,
        migrationReady,
        playerPoolReady: false,
        databaseIdentity,
        missingTables: [],
        missingColumns: [],
        missingEnums: [],
        missingRelationships: [],
        missingIndexes: [],
        missingConstraints: [],
        appliedMigrationsCount,
        expectedMigrationsCount,
        pendingMigrationsCount,
        playersCount,
        availablePlayersCount,
        expectedMainPoolTotal: 300,
        setCounts,
        setOPrePopulatedCount,
        missingOrIncompleteSets,
        cached: false,
        checkedAt,
        message: `Player catalog incomplete (${availablePlayersCount}/300 available players; ${missingOrIncompleteSets.length} set(s) incomplete). Run npm run db:seed.`,
      };
    }

    return {
      ok: true,
      status: 'healthy',
      dbStatus: 'DB_READY',
      retryable: false,
      coldStartRecovered,
      retryAttempts,
      readinessCode: 'READY',
      diagnosticCategory: 'READY',
      database: 'connected',
      dbLatencyMs: latencyMs,
      schemaReady: true,
      migrationReady,
      playerPoolReady: true,
      databaseIdentity,
      missingTables: [],
      missingColumns: [],
      missingEnums: [],
      missingRelationships: [],
      missingIndexes: [],
      missingConstraints: [],
      appliedMigrationsCount,
      expectedMigrationsCount,
      pendingMigrationsCount,
      playersCount,
      availablePlayersCount,
      expectedMainPoolTotal: 300,
      setCounts,
      setOPrePopulatedCount,
      missingOrIncompleteSets: [],
      cached: false,
      checkedAt,
      message: 'Database ready (schema verified and 300-player catalog available).',
    };
  } catch (err) {
    const classified = classifyConnectionError(err);
    console.error(
      '[readiness] Readiness inspection failed:',
      classified.sanitizedDetail
    );
    return {
      ok: false,
      status: 'degraded',
      dbStatus: classified.dbStatus,
      retryable: classified.retryable,
      coldStartRecovered,
      retryAttempts,
      readinessCode: classified.code,
      diagnosticCategory: classified.category,
      database: 'unreachable',
      dbLatencyMs: Number((performance.now() - start).toFixed(2)),
      schemaReady: false,
      migrationReady: null,
      playerPoolReady: false,
      databaseIdentity: defaultIdentity,
      missingTables: [],
      missingColumns: [],
      missingEnums: [],
      missingRelationships: [],
      missingIndexes: [],
      missingConstraints: [],
      appliedMigrationsCount: null,
      expectedMigrationsCount,
      pendingMigrationsCount: null,
      playersCount: 0,
      availablePlayersCount: 0,
      expectedMainPoolTotal: 300,
      setCounts: {},
      setOPrePopulatedCount: 0,
      missingOrIncompleteSets: [],
      cached: false,
      checkedAt,
      message: classified.message,
    };
  }
}

export type DiagnosticStatus =
  | 'READY'
  | 'CONFIGURATION_ERROR'
  | 'CONNECTION_ERROR'
  | 'SCHEMA_NOT_READY'
  | 'MIGRATION_PENDING';

export interface DatabaseDiagnosticsReport {
  ok: boolean;
  diagnosticStatus: DiagnosticStatus;
  dbStatus: DbHealthStatus;
  connectivity: {
    connected: boolean;
    latencyMs: number;
  };
  database: {
    name: string | null;
    user: string | null;
    schema: string | null;
    serverVersion: string | null;
    endpointMode: PostgresEndpointMode;
    unpooledEndpointMode: PostgresEndpointMode;
    neonBranch: string | null;
  };
  migrations: {
    trackingTablePresent: boolean;
    appliedCount: number | null;
    expectedCount: number | null;
    pendingCount: number | null;
    migrationReady: boolean | null;
  };
  environment: DatabaseEnvironmentValidation;
  readiness: DatabaseReadinessReport | null;
  checkedAt: string;
  message: string;
}

/**
 * Runs non-destructive CLI/operational database diagnostics covering connectivity,
 * current database/user/schema/version, migration tracking, environment validation,
 * and pooled vs direct endpoint detection without ever exposing secrets.
 */
export async function runDatabaseDiagnostics(
  dbOverride?: AppDatabase,
  options?: { skipEnvValidation?: boolean }
): Promise<DatabaseDiagnosticsReport> {
  const checkedAt = new Date().toISOString();
  const environment = validateDatabaseEnvironment();

  if (!dbOverride && !options?.skipEnvValidation && !environment.ok) {
    return {
      ok: false,
      diagnosticStatus: 'CONFIGURATION_ERROR',
      dbStatus: 'DATABASE_URL_INVALID',
      connectivity: { connected: false, latencyMs: 0 },
      database: {
        name: environment.pooled.databaseName,
        user: null,
        schema: null,
        serverVersion: null,
        endpointMode: environment.pooled.endpointMode,
        unpooledEndpointMode: environment.unpooled.endpointMode,
        neonBranch: environment.neonBranch,
      },
      migrations: {
        trackingTablePresent: false,
        appliedCount: null,
        expectedCount: getExpectedMigrationsCount(),
        pendingCount: null,
        migrationReady: null,
      },
      environment,
      readiness: null,
      checkedAt,
      message: `Configuration error: ${environment.issues.join(' ')}`,
    };
  }

  const readiness = await validateDatabaseReadiness(dbOverride, {
    forceRefresh: true,
  });

  if (readiness.readinessCode === 'DB_NOT_CONFIGURED') {
    return {
      ok: false,
      diagnosticStatus: 'CONFIGURATION_ERROR',
      dbStatus: readiness.dbStatus,
      connectivity: { connected: false, latencyMs: readiness.dbLatencyMs },
      database: {
        name: readiness.databaseIdentity.databaseName,
        user: null,
        schema: null,
        serverVersion: null,
        endpointMode: environment.pooled.endpointMode,
        unpooledEndpointMode: environment.unpooled.endpointMode,
        neonBranch: environment.neonBranch,
      },
      migrations: {
        trackingTablePresent: false,
        appliedCount: null,
        expectedCount: readiness.expectedMigrationsCount,
        pendingCount: null,
        migrationReady: null,
      },
      environment,
      readiness,
      checkedAt,
      message: readiness.message,
    };
  }

  if (readiness.database === 'unreachable') {
    return {
      ok: false,
      diagnosticStatus: 'CONNECTION_ERROR',
      dbStatus: readiness.dbStatus,
      connectivity: { connected: false, latencyMs: readiness.dbLatencyMs },
      database: {
        name: readiness.databaseIdentity.databaseName,
        user: null,
        schema: null,
        serverVersion: null,
        endpointMode: environment.pooled.endpointMode,
        unpooledEndpointMode: environment.unpooled.endpointMode,
        neonBranch: environment.neonBranch,
      },
      migrations: {
        trackingTablePresent: false,
        appliedCount: null,
        expectedCount: readiness.expectedMigrationsCount,
        pendingCount: null,
        migrationReady: null,
      },
      environment,
      readiness,
      checkedAt,
      message: readiness.message,
    };
  }

  let dbUser: string | null = null;
  let serverVersion: string | null = null;
  let dbName = readiness.databaseIdentity.databaseName;
  let dbSchema = readiness.databaseIdentity.schemaName;
  let trackingTablePresent = readiness.appliedMigrationsCount !== null;

  try {
    const db = dbOverride ?? getDb();
    const [pgMetaRes, trackRes] = await Promise.all([
      db.execute(sql`
        SELECT
          current_database() AS database_name,
          current_user AS user_name,
          current_schema() AS schema_name,
          version() AS server_version
      `),
      db.execute(sql`SELECT to_regclass('drizzle.__drizzle_migrations') AS reg`),
    ]);

    const pgMetaRow = (pgMetaRes.rows?.[0] ?? null) as {
      database_name?: unknown;
      user_name?: unknown;
      schema_name?: unknown;
      server_version?: unknown;
    } | null;

    if (typeof pgMetaRow?.database_name === 'string') {
      dbName = pgMetaRow.database_name;
    }
    if (typeof pgMetaRow?.user_name === 'string') {
      dbUser = pgMetaRow.user_name;
    }
    if (typeof pgMetaRow?.schema_name === 'string') {
      dbSchema = pgMetaRow.schema_name;
    }
    if (typeof pgMetaRow?.server_version === 'string') {
      serverVersion = pgMetaRow.server_version;
    }

    const trackRow = (trackRes.rows?.[0] ?? null) as { reg?: unknown } | null;
    trackingTablePresent = Boolean(trackRow?.reg);
  } catch {
    // Keep partial metadata from readiness report if auxiliary metadata query fails
  }

  let diagnosticStatus: DiagnosticStatus = 'READY';
  if (!readiness.schemaReady) {
    diagnosticStatus =
      readiness.diagnosticCategory === 'MIGRATION_PENDING' ||
      (typeof readiness.pendingMigrationsCount === 'number' &&
        readiness.pendingMigrationsCount > 0)
        ? 'MIGRATION_PENDING'
        : 'SCHEMA_NOT_READY';
  } else if (
    typeof readiness.pendingMigrationsCount === 'number' &&
    readiness.pendingMigrationsCount > 0
  ) {
    diagnosticStatus = 'MIGRATION_PENDING';
  }

  const ok = diagnosticStatus === 'READY' && readiness.ok;

  return {
    ok,
    diagnosticStatus,
    dbStatus: ok ? 'DB_READY' : readiness.dbStatus,
    connectivity: {
      connected: true,
      latencyMs: readiness.dbLatencyMs,
    },
    database: {
      name: dbName,
      user: dbUser,
      schema: dbSchema,
      serverVersion,
      endpointMode: environment.pooled.endpointMode,
      unpooledEndpointMode: environment.unpooled.endpointMode,
      neonBranch: environment.neonBranch,
    },
    migrations: {
      trackingTablePresent,
      appliedCount: readiness.appliedMigrationsCount,
      expectedCount: readiness.expectedMigrationsCount,
      pendingCount: readiness.pendingMigrationsCount,
      migrationReady: readiness.migrationReady,
    },
    environment,
    readiness,
    checkedAt,
    message: readiness.message,
  };
}
