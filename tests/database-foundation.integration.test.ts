import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { sql } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '@/db/schema';
import { setTestDatabase, type AppDatabase } from '@/db';
import { setupTestDatabase } from './helpers/test-db';
import {
  inspectPostgresUrl,
  validateDatabaseEnvironment,
} from '@/lib/neon-env';
import {
  runDatabaseDiagnostics,
  validateDatabaseReadiness,
} from '@/lib/services/db-readiness';
import { GET as healthRoute } from '@/app/api/health/route';

describe('Phase 1 Database Foundation — Environment, Diagnostics & Health', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;

  const savedEnv = { ...process.env };

  beforeEach(async () => {
    const setup = await setupTestDatabase({ seedPlayers: true });
    cleanupDb = setup.cleanup;
    db = setup.db;
  });

  afterEach(async () => {
    process.env = { ...savedEnv };
    await cleanupDb();
  });

  it('inspects pooled vs direct URLs and validates environment separation without leaking credentials', () => {
    const pooledCheck = inspectPostgresUrl(
      'postgresql://secret_user:super_secret_pw@ep-alpha-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
      'pooled'
    );
    expect(pooledCheck.configured).toBe(true);
    expect(pooledCheck.valid).toBe(true);
    expect(pooledCheck.endpointMode).toBe('pooled');
    expect(pooledCheck.isNeonHost).toBe(true);
    expect(pooledCheck.databaseName).toBe('neondb');

    const serialized = JSON.stringify(pooledCheck);
    expect(serialized).not.toContain('secret_user');
    expect(serialized).not.toContain('super_secret_pw');
    expect(serialized).not.toContain('ep-alpha-pooler');

    // Misconfigured: pooled URL provided for DATABASE_URL_UNPOOLED
    const badDirect = inspectPostgresUrl(
      'postgresql://user:pass@ep-alpha-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require',
      'direct'
    );
    expect(badDirect.valid).toBe(false);
    expect(badDirect.issues[0]).toContain('direct');

    // Matching pooled & unpooled Neon endpoints + dev branch
    process.env.DATABASE_URL =
      'postgresql://u:p@ep-alpha-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
    process.env.DATABASE_URL_UNPOOLED =
      'postgresql://u:p@ep-alpha.us-east-2.aws.neon.tech/neondb?sslmode=require';
    process.env.NEON_BRANCH = 'dev';
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';

    const okEnv = validateDatabaseEnvironment();
    expect(okEnv.ok).toBe(true);
    expect(okEnv.sameDatabaseName).toBe(true);
    expect(okEnv.sameNeonEndpointBase).toBe(true);
    expect(okEnv.productionTargetInNonProd).toBe(false);

    // Mismatched branches + non-prod targeting production branch
    process.env.DATABASE_URL_UNPOOLED =
      'postgresql://u:p@ep-beta.us-east-2.aws.neon.tech/otherdb?sslmode=require';
    process.env.NEON_BRANCH = 'production';
    const badEnv = validateDatabaseEnvironment();
    expect(badEnv.ok).toBe(false);
    expect(badEnv.sameDatabaseName).toBe(false);
    expect(badEnv.sameNeonEndpointBase).toBe(false);
    expect(badEnv.productionTargetInNonProd).toBe(true);
    expect(badEnv.warnings.some((w) => w.includes('NEON_BRANCH=production'))).toBe(
      true
    );
  });

  it('classifies READY, CONFIGURATION_ERROR, CONNECTION_ERROR, SCHEMA_NOT_READY, and MIGRATION_PENDING', async () => {
    // 1. READY on seeded PGlite DB
    process.env.DATABASE_URL =
      'postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
    process.env.DATABASE_URL_UNPOOLED =
      'postgresql://u:p@ep-test.us-east-2.aws.neon.tech/neondb?sslmode=require';
    const readyDiag = await runDatabaseDiagnostics(db);
    expect(readyDiag.ok).toBe(true);
    expect(readyDiag.diagnosticStatus).toBe('READY');
    expect(readyDiag.connectivity.connected).toBe(true);
    expect(readyDiag.database.name).toBeTruthy();
    expect(readyDiag.database.schema).toBe('public');
    expect(readyDiag.database.serverVersion).toContain('PostgreSQL');
    expect(readyDiag.database.endpointMode).toBe('pooled');
    expect(readyDiag.database.unpooledEndpointMode).toBe('direct');

    // 2. CONFIGURATION_ERROR when DATABASE_URL is missing
    delete process.env.DATABASE_URL;
    setTestDatabase(null);
    const configDiag = await runDatabaseDiagnostics();
    expect(configDiag.ok).toBe(false);
    expect(configDiag.diagnosticStatus).toBe('CONFIGURATION_ERROR');

    // 3. CONNECTION_ERROR when DB execution throws a connection error
    process.env.DATABASE_URL =
      'postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
    const brokenDb = {
      execute: async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
      },
    } as unknown as AppDatabase;
    const connDiag = await runDatabaseDiagnostics(brokenDb);
    expect(connDiag.ok).toBe(false);
    expect(connDiag.diagnosticStatus).toBe('CONNECTION_ERROR');
    expect(connDiag.connectivity.connected).toBe(false);

    // 4. SCHEMA_NOT_READY when required tables are missing
    const partialPg = new PGlite();
    await partialPg.exec(`CREATE TABLE "rooms" ("id" uuid PRIMARY KEY);`);
    const partialDb = drizzle(partialPg, { schema }) as unknown as AppDatabase;
    try {
      const schemaDiag = await runDatabaseDiagnostics(partialDb);
      expect(schemaDiag.ok).toBe(false);
      expect(schemaDiag.diagnosticStatus).toBe('SCHEMA_NOT_READY');
      expect(schemaDiag.readiness?.missingTables).toContain('players');
    } finally {
      await partialPg.close();
    }

    // 5. MIGRATION_PENDING when drizzle.__drizzle_migrations has fewer applied rows than journal
    setTestDatabase(db);
    await db.execute(sql`CREATE SCHEMA IF NOT EXISTS drizzle`);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (
        id serial PRIMARY KEY,
        hash text NOT NULL,
        created_at bigint
      )
    `);
    await db.execute(
      sql`INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ('0000_init', 1)`
    );
    const migDiag = await runDatabaseDiagnostics(db);
    expect(migDiag.ok).toBe(false);
    expect(migDiag.diagnosticStatus).toBe('MIGRATION_PENDING');
    expect(migDiag.migrations.trackingTablePresent).toBe(true);
    expect(migDiag.migrations.appliedCount).toBe(1);
    expect(migDiag.migrations.pendingCount).toBeGreaterThan(0);
    expect(migDiag.migrations.migrationReady).toBe(false);

    // 6. validateDatabaseReadiness & /api/health MUST NOT report READY when migrations are pending
    const readinessWithPendingMig = await validateDatabaseReadiness(db, {
      forceRefresh: true,
    });
    expect(readinessWithPendingMig.ok).toBe(false);
    expect(readinessWithPendingMig.readinessCode).toBe('DB_SCHEMA_OUTDATED');
    expect(readinessWithPendingMig.diagnosticCategory).toBe('MIGRATION_PENDING');
    expect(readinessWithPendingMig.migrationReady).toBe(false);

    const healthPendingRes = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(healthPendingRes.status).toBe(503);
    const healthPendingBody = await healthPendingRes.json();
    expect(healthPendingBody.ok).toBe(false);
    expect(healthPendingBody.diagnosticCategory).toBe('MIGRATION_PENDING');
  });

  it('detects column type/nullability schema drift and un-backfilled player valuations', async () => {
    // 1. Un-backfilled player valuations (300 players, 0 MARQUEE) -> PLAYER_POOL_INCOMPLETE
    await db.execute(sql`UPDATE players SET auction_tier = 'REGULAR'`);
    const unbackfilled = await validateDatabaseReadiness(db, { forceRefresh: true });
    expect(unbackfilled.ok).toBe(false);
    expect(unbackfilled.readinessCode).toBe('PLAYER_POOL_INCOMPLETE');
    expect(unbackfilled.message).toContain('backfill');

    // Restore MARQUEE tier for Virat Kohli, then introduce column nullability/type drift
    await db.execute(
      sql`UPDATE players SET auction_tier = 'MARQUEE' WHERE full_name = 'Virat Kohli'`
    );
    await db.execute(
      sql`ALTER TABLE players ALTER COLUMN auction_tier DROP NOT NULL`
    );
    const driftReport = await validateDatabaseReadiness(db, { forceRefresh: true });
    expect(driftReport.ok).toBe(false);
    expect(driftReport.readinessCode).toBe('DB_SCHEMA_OUTDATED');
    expect(driftReport.diagnosticCategory).toBe('SCHEMA_DRIFT');
    expect(driftReport.columnTypeMismatches).toContainEqual(
      expect.objectContaining({
        table: 'players',
        column: 'auction_tier',
      })
    );
  });

  it('GET /api/health reports safe databaseIdentity and migration readiness without leaking sensitive details', async () => {
    process.env.DATABASE_URL =
      'postgresql://hidden_user:hidden_password@ep-secret-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
    process.env.NEON_BRANCH = 'dev';

    const res = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.ok).toBe(true);
    expect(body.databaseIdentity).toEqual({
      databaseName: expect.any(String),
      schemaName: 'public',
      endpointMode: 'pooled',
      neonBranch: 'dev',
    });
    expect(body).toHaveProperty('migrationReady');
    expect(body).toHaveProperty('appliedMigrationsCount');
    expect(body).toHaveProperty('expectedMigrationsCount');

    const rawBody = JSON.stringify(body);
    expect(rawBody).not.toContain('hidden_user');
    expect(rawBody).not.toContain('hidden_password');
    expect(rawBody).not.toContain('ep-secret-pooler');
    expect(rawBody).not.toContain('serverVersion');
  });
});
