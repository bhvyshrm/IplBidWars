import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '@/db/schema';
import { auctionBids } from '@/db/schema';
import { setTestDatabase, type AppDatabase } from '@/db';
import { setupTestDatabase } from './helpers/test-db';
import { getNeonPostgresUrl, DatabaseConfigError } from '@/lib/neon-env';
import {
  classifyDbError,
  computeBackoffDelayMs,
  resetDbWakeStateForTests,
  wakeDbComputeOnce,
  withDbRetry,
} from '@/lib/db/resilience';
import {
  invalidateDatabaseReadinessCache,
  validateDatabaseReadiness,
} from '@/lib/services/db-readiness';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { placeBidInSession } from '@/lib/services/auction-service';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { GET as healthRoute } from '@/app/api/health/route';
import { GET as getSpSessionRoute } from '@/app/api/single-player/[code]/route';
import { POST as spBidRoute } from '@/app/api/single-player/[code]/bid/route';
import { POST as spAiTickRoute } from '@/app/api/single-player/[code]/ai-tick/route';
import { isTransientApiError, RoomApiError } from '@/lib/api/rooms-client';

describe('Neon Compute Resilience, Cold Start, Idempotency & Health Diagnostics', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;
  const savedEnv = { ...process.env };

  beforeEach(async () => {
    resetDbWakeStateForTests();
    invalidateDatabaseReadinessCache();
    const setup = await setupTestDatabase({ seedPlayers: true });
    db = setup.db;
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    process.env = { ...savedEnv };
    resetDbWakeStateForTests();
    invalidateDatabaseReadinessCache();
    await cleanupDb();
  });

  it('1 & 2 & 3. Wakes cleanly on first connection after idle, retries transient errors with bounded jitter, and never retries non-transient SQL errors', async () => {
    // Verify exponential backoff + jitter stays strictly bounded
    const delays = [0, 1, 2, 3].map((i) =>
      computeBackoffDelayMs(i, {
        baseDelayMs: 400,
        maxDelayMs: 2500,
        randomFn: () => 0.5,
      })
    );
    expect(delays[0]).toBeGreaterThanOrEqual(300);
    expect(delays[0]).toBeLessThanOrEqual(400);
    expect(delays[1]).toBeGreaterThan(delays[0]);
    expect(delays[3]).toBeLessThanOrEqual(2500);

    // 1. Transient cold-start failures (57P01 / fetch failed) recover on retry
    let coldAttempts = 0;
    const retryDelays: number[] = [];
    const coldRes = await withDbRetry(
      async () => {
        coldAttempts += 1;
        if (coldAttempts <= 2) {
          const err = new Error('terminating connection due to administrator command') as Error & {
            code?: string;
          };
          err.code = coldAttempts === 1 ? '57P01' : '57P03';
          throw err;
        }
        return 'awake';
      },
      {
        maxAttempts: 4,
        baseDelayMs: 20,
        maxDelayMs: 100,
        sleepFn: async () => {},
        onRetry: ({ delayMs }) => retryDelays.push(delayMs),
      }
    );

    expect(coldRes.result).toBe('awake');
    expect(coldRes.attempts).toBe(3);
    expect(coldRes.recoveredFromTransient).toBe(true);
    expect(retryDelays).toHaveLength(2);

    // 2. Singleflight wake-up coalesces concurrent cold-start probes into 1 execution
    let wakeExecutions = 0;
    await Promise.all([
      wakeDbComputeOnce(async () => {
        wakeExecutions += 1;
        await new Promise((r) => setTimeout(r, 15));
      }),
      wakeDbComputeOnce(async () => {
        wakeExecutions += 1;
      }),
      wakeDbComputeOnce(async () => {
        wakeExecutions += 1;
      }),
    ]);
    expect(wakeExecutions).toBe(1);

    // 3. Non-transient SQL errors (23505 unique violation, 42601 syntax, 53000 quota) are NEVER retried
    for (const pgCode of ['23505', '42601', '53000', '42P01']) {
      let attempts = 0;
      await expect(
        withDbRetry(
          async () => {
            attempts += 1;
            const err = new Error(`PG error ${pgCode}`) as Error & { code?: string };
            err.code = pgCode;
            throw err;
          },
          { maxAttempts: 4, sleepFn: async () => {} }
        )
      ).rejects.toThrow();
      expect(attempts).toBe(1);
    }

    // Verify validateDatabaseReadiness recovers from transient first-query cold start
    let firstSelect = true;
    const coldRecoveringDb = {
      execute: async (query: unknown) => {
        if (firstSelect) {
          firstSelect = false;
          throw new TypeError('fetch failed');
        }
        return db.execute(query as Parameters<AppDatabase['execute']>[0]);
      },
    } as unknown as AppDatabase;

    const readiness = await validateDatabaseReadiness(coldRecoveringDb, {
      forceRefresh: true,
      retryOptions: { maxAttempts: 3, sleepFn: async () => {} },
    });
    expect(readiness.ok).toBe(true);
    expect(readiness.dbStatus).toBe('DB_READY');
    expect(readiness.coldStartRecovered).toBe(true);
    expect(readiness.retryAttempts).toBe(2);
  });

  it('4. Stops cleanly after bounded exhausted retries and classifies DB_COMPUTE_WAKING vs DB_CONNECTION_FAILED', async () => {
    let attempts = 0;
    await expect(
      withDbRetry(
        async () => {
          attempts += 1;
          throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
        },
        {
          maxAttempts: 4,
          baseDelayMs: 5,
          maxTotalWaitMs: 500,
          sleepFn: async () => {},
        }
      )
    ).rejects.toThrow(/ECONNREFUSED/);
    expect(attempts).toBe(4);

    // Exhausted ECONNREFUSED -> DB_CONNECTION_FAILED
    const refusedDb = {
      execute: async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
      },
    } as unknown as AppDatabase;
    const refusedReport = await validateDatabaseReadiness(refusedDb, {
      forceRefresh: true,
      retryOptions: { maxAttempts: 2, sleepFn: async () => {} },
    });
    expect(refusedReport.ok).toBe(false);
    expect(refusedReport.dbStatus).toBe('DB_CONNECTION_FAILED');

    // Explicit compute starting up (57P03) -> DB_COMPUTE_WAKING (retryable)
    const wakingDb = {
      execute: async () => {
        const err = new Error('the database system is starting up') as Error & {
          code?: string;
        };
        err.code = '57P03';
        throw err;
      },
    } as unknown as AppDatabase;
    const wakingReport = await validateDatabaseReadiness(wakingDb, {
      forceRefresh: true,
      retryOptions: { maxAttempts: 2, sleepFn: async () => {} },
    });
    expect(wakingReport.ok).toBe(false);
    expect(wakingReport.dbStatus).toBe('DB_COMPUTE_WAKING');
    expect(wakingReport.retryable).toBe(true);
  });

  it('5. Rejects invalid DATABASE_URL formats immediately without retries and reports DATABASE_URL_INVALID', async () => {
    const invalidUris = [
      '"postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require"',
      "psql 'postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require'",
      'http://localhost:5432/neondb',
      'postgresql://u:p@ep-test-pooler.us-east-2.aws.neon.tech/',
    ];

    for (const uri of invalidUris) {
      process.env.DATABASE_URL = uri;
      expect(() => getNeonPostgresUrl()).toThrow(DatabaseConfigError);
    }

    // Verify /api/health returns 503 with DATABASE_URL_INVALID & DB_NOT_CONFIGURED
    process.env.DATABASE_URL = '"postgresql://secret_user:secret_pass@ep-x-pooler.us-east-2.aws.neon.tech/neondb"';
    setTestDatabase(null);

    const res = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.dbStatus).toBe('DATABASE_URL_INVALID');
    expect(json.readinessCode).toBe('DB_NOT_CONFIGURED');
    expect(json.retryable).toBe(false);
    const serialized = JSON.stringify(json);
    expect(serialized).not.toContain('secret_user');
    expect(serialized).not.toContain('secret_pass');
  });

  it('6 & 7. Preserves persisted auction state when DB is temporarily unavailable mid-auction and recovers cleanly on reconnect', async () => {
    const createRes = await createSinglePlayerSession({
      playerName: 'ResilienceCaptain',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });
    const code = createRes.room.code;
    const cookieHeader = `${getRoomCookieName(code)}=${createRes.sessionToken}`;
    const basePrice = createRes.session.currentPlayer!.basePrice;

    // Place a valid persisted bid before the interruption
    const bidRes = await spBidRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${code}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
        },
        body: JSON.stringify({ expectedAmount: basePrice, requestId: 'req-pre-outage' }),
      }),
      { params: Promise.resolve({ code }) }
    );
    expect(bidRes.status).toBe(200);
    const bidJson = await bidRes.json();
    expect(bidJson.auction.leadingFranchiseId).toBe('csk');
    expect(bidJson.auction.currentBid).toBe(basePrice);

    // Simulate temporary DB unavailability mid-auction (compute waking 57P03)
    const outageDb = {
      execute: async () => {
        throw Object.assign(new Error('endpoint is starting'), { code: '57P03' });
      },
      select: () => {
        throw Object.assign(new Error('endpoint is starting'), { code: '57P03' });
      },
      transaction: async () => {
        throw Object.assign(new Error('endpoint is starting'), { code: '57P03' });
      },
    } as unknown as AppDatabase;

    setTestDatabase(outageDb);

    // AI tick must surface 503 DB_COMPUTE_WAKING (retryable) without corrupting auction state
    const tickOutageRes = await spAiTickRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${code}/ai-tick`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ code }) }
    );
    expect(tickOutageRes.status).toBe(503);
    const tickOutageJson = await tickOutageRes.json();
    expect(tickOutageJson.code).toBe('DB_CONNECTION_FAILED');
    expect(tickOutageJson.dbStatus).toBe('DB_COMPUTE_WAKING');
    expect(tickOutageJson.retryable).toBe(true);

    // Verify client transient detector recognizes it as recoverable
    expect(
      isTransientApiError(
        new RoomApiError(tickOutageJson.error, tickOutageRes.status, tickOutageJson.code, {
          dbStatus: tickOutageJson.dbStatus,
          retryable: tickOutageJson.retryable,
        })
      )
    ).toBe(true);

    // Restore DB connectivity and verify full session recovery
    setTestDatabase(db);
    const recoverRes = await getSpSessionRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${code}`, {
        method: 'GET',
        headers: { Cookie: cookieHeader },
      }),
      { params: Promise.resolve({ code }) }
    );
    expect(recoverRes.status).toBe(200);
    const recovered = await recoverRes.json();
    expect(recovered.auction.leadingFranchiseId).toBe('csk');
    expect(recovered.auction.currentBid).toBe(basePrice);
    expect(recovered.session.players).toHaveLength(300);
  });

  it('8. Prevents duplicate bids on retried requests (with requestId idempotency and without requestId)', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'IdempotentCaptain',
      franchiseId: 'mi',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });
    const roomId = created.room.id;
    const sessionId = created.session.id;
    const participantId = created.participantId;
    const basePrice = created.session.currentPlayer!.basePrice;

    // 1. Retrying exact same requestId returns deduplicated=true and inserts only 1 bid row
    const first = await placeBidInSession(roomId, participantId, basePrice, {
      requestId: 'client-bid-uuid-1234',
    });
    expect(first.ok).toBe(true);
    if (!first.ok) throw new Error(first.error);
    expect(first.session.currentBid).toBe(basePrice);

    const retrySameReqId = await placeBidInSession(roomId, participantId, basePrice, {
      requestId: 'client-bid-uuid-1234',
    });
    expect(retrySameReqId.ok).toBe(true);
    if (!retrySameReqId.ok) throw new Error(retrySameReqId.error);
    expect(retrySameReqId.deduplicated).toBe(true);

    // 2. Retrying without requestId is rejected safely with ALREADY_LEADING
    const retryNoReqId = await placeBidInSession(roomId, participantId, basePrice);
    expect(retryNoReqId.ok).toBe(false);
    if (!retryNoReqId.ok) {
      expect(retryNoReqId.code).toBe('ALREADY_LEADING');
    }

    const persistedBids = await db
      .select()
      .from(auctionBids)
      .where(eq(auctionBids.auctionSessionId, sessionId));
    expect(persistedBids).toHaveLength(1);
    expect(Number(persistedBids[0].bidAmount)).toBe(basePrice);
  });

  it('9. Health endpoint accurately distinguishes all 6 canonical statuses without leaking sensitive details', async () => {
    process.env.DATABASE_URL =
      'postgresql://user_secret:pw_secret@ep-host-pooler.us-east-2.aws.neon.tech/neondb?sslmode=require';
    process.env.NEON_BRANCH = 'dev';

    // A. DB_READY
    const readyRes = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(readyRes.status).toBe(200);
    const readyJson = await readyRes.json();
    expect(readyJson.dbStatus).toBe('DB_READY');

    // B. DB_SCHEMA_NOT_READY
    const partialPg = new PGlite();
    await partialPg.exec(`CREATE TABLE "rooms" ("id" uuid PRIMARY KEY);`);
    const partialDb = drizzle(partialPg, { schema }) as unknown as AppDatabase;
    setTestDatabase(partialDb);
    try {
      const schemaRes = await healthRoute(
        new NextRequest('http://localhost:3000/api/health?refresh=true')
      );
      expect(schemaRes.status).toBe(503);
      const schemaJson = await schemaRes.json();
      expect(schemaJson.dbStatus).toBe('DB_SCHEMA_NOT_READY');
      expect(schemaJson.retryable).toBe(false);
    } finally {
      await partialPg.close();
      setTestDatabase(db);
    }

    // C. DB_QUOTA_EXCEEDED (SQLSTATE 53000 / HTTP 402)
    const quotaClass = classifyDbError(
      Object.assign(new Error('Your account or project has exceeded the quota'), {
        code: '53000',
      })
    );
    expect(quotaClass.category).toBe('DB_QUOTA_EXCEEDED');
    expect(quotaClass.transient).toBe(false);

    const quotaDb = {
      execute: async () => {
        const err = new Error('Your project has exceeded the quota') as Error & {
          code?: string;
        };
        err.code = '53000';
        throw err;
      },
    } as unknown as AppDatabase;
    const quotaReport = await validateDatabaseReadiness(quotaDb, {
      forceRefresh: true,
    });
    expect(quotaReport.ok).toBe(false);
    expect(quotaReport.dbStatus).toBe('DB_QUOTA_EXCEEDED');
    expect(quotaReport.retryable).toBe(false);

    // Verify no secret credentials appear in any health payload
    const raw = JSON.stringify(readyJson);
    expect(raw).not.toContain('user_secret');
    expect(raw).not.toContain('pw_secret');
    expect(raw).not.toContain('ep-host-pooler');
  });
});
