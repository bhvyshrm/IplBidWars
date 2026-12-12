import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq, sql } from 'drizzle-orm';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import * as schema from '@/db/schema';
import { setTestDatabase, type AppDatabase } from '@/db';
import { setupTestDatabase } from './helpers/test-db';
import { validateDatabaseReadiness } from '@/lib/services/db-readiness';
import { gameplayEvents, userFeedback } from '@/db/schema';
import { GET as healthRoute } from '@/app/api/health/route';
import { POST as submitFeedbackRoute } from '@/app/api/feedback/route';
import {
  GET as getAdminOpsRoute,
  PATCH as patchAdminOpsRoute,
} from '@/app/api/admin/ops/route';
import { POST as adminLoginRoute } from '@/app/api/admin/session/route';
import { ADMIN_SESSION_COOKIE_NAME } from '@/lib/auth/admin-auth';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { recordGameplayEventSafe } from '@/lib/services/operations-service';

describe('Phase 7 Operations, Health Monitoring, Telemetry & Admin Ops', () => {
  let cleanupDb: () => Promise<void>;
  let db: AppDatabase;

  beforeEach(async () => {
    const setup = await setupTestDatabase({ seedPlayers: true });
    cleanupDb = setup.cleanup;
    db = setup.db;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  async function loginAsAdminCookie(): Promise<string> {
    const loginRes = await adminLoginRoute(
      new NextRequest('http://localhost:3000/api/admin/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminKey: 'ipl-bidwars-local-dev-admin-key' }),
      })
    );
    expect(loginRes.status).toBe(200);
    const cookie = loginRes.cookies.get(ADMIN_SESSION_COOKIE_NAME);
    expect(cookie).toBeDefined();
    return `${ADMIN_SESSION_COOKIE_NAME}=${cookie!.value}`;
  }

  it('1. GET /api/health reports connected database and seeded 300-player pool', async () => {
    const res = await healthRoute(new NextRequest('http://localhost:3000/api/health'));
    expect(res.status).toBe(200);

    const payload = await res.json();
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe('healthy');
    expect(payload.readinessCode).toBe('READY');
    expect(payload.diagnosticCategory).toBe('READY');
    expect(payload.database).toBe('connected');
    expect(payload.schemaReady).toBe(true);
    expect(payload.playerPoolReady).toBe(true);
    expect(payload.missingTablesCount).toBe(0);
    expect(payload.missingColumnsCount).toBe(0);
    expect(payload.playersCount).toBe(300);
    expect(payload.availablePlayersCount).toBe(300);
    expect(typeof payload.dbLatencyMs).toBe('number');
    expect(typeof payload.uptimeSec).toBe('number');
    expect(typeof payload.timestamp).toBe('string');
  });

  it('1b. GET /api/health & validateDatabaseReadiness separately detect missing schema, empty player pool, and missing DATABASE_URL', async () => {
    // 1. Valid schema but empty player pool -> PLAYER_POOL_EMPTY (503)
    await db.execute(sql`TRUNCATE TABLE players CASCADE`);
    const emptyPoolRes = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(emptyPoolRes.status).toBe(503);
    const emptyPoolJson = await emptyPoolRes.json();
    expect(emptyPoolJson.ok).toBe(false);
    expect(emptyPoolJson.database).toBe('connected');
    expect(emptyPoolJson.schemaReady).toBe(true);
    expect(emptyPoolJson.playerPoolReady).toBe(false);
    expect(emptyPoolJson.readinessCode).toBe('PLAYER_POOL_EMPTY');
    expect(emptyPoolJson.diagnosticCategory).toBe('PLAYER_POOL_EMPTY');
    expect(emptyPoolJson.playersCount).toBe(0);

    // 2. Missing table & missing column -> DB_SCHEMA_OUTDATED (503) with exact missing diagnostics
    const partialPg = new PGlite();
    await partialPg.exec(`
      CREATE TABLE "rooms" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
        "code" varchar(12) NOT NULL
      );
    `);
    const partialDb = drizzle(partialPg, { schema }) as unknown as AppDatabase;
    setTestDatabase(partialDb);
    try {
      const schemaReport = await validateDatabaseReadiness();
      expect(schemaReport.ok).toBe(false);
      expect(schemaReport.readinessCode).toBe('DB_SCHEMA_OUTDATED');
      expect(schemaReport.diagnosticCategory).toBe('MISSING_REQUIRED_TABLE');
      expect(schemaReport.schemaReady).toBe(false);
      expect(schemaReport.missingTables).toContain('players');
      expect(schemaReport.missingTables).toContain('auction_sessions');
      expect(schemaReport.missingColumns).toContainEqual({
        table: 'rooms',
        column: 'game_mode',
      });
      expect(schemaReport.missingEnums.length).toBeGreaterThan(0);

      const schemaRes = await healthRoute(
        new NextRequest('http://localhost:3000/api/health')
      );
      expect(schemaRes.status).toBe(503);
      const schemaJson = await schemaRes.json();
      expect(schemaJson.readinessCode).toBe('DB_SCHEMA_OUTDATED');
      expect(schemaJson.schemaReady).toBe(false);
      expect(schemaJson.missingTablesCount).toBeGreaterThan(0);
      expect(schemaJson.missingColumnsCount).toBeGreaterThan(0);
    } finally {
      await partialPg.close();
      setTestDatabase(db);
    }

    // 3. Missing column (all tables present, 1 column dropped) -> MISSING_REQUIRED_COLUMN
    await db.execute(sql`ALTER TABLE auction_sessions DROP COLUMN state_version`);
    const missingColRes = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(missingColRes.status).toBe(503);
    const missingColJson = await missingColRes.json();
    expect(missingColJson.readinessCode).toBe('DB_SCHEMA_OUTDATED');
    expect(missingColJson.diagnosticCategory).toBe('MISSING_REQUIRED_COLUMN');
    expect(missingColJson.missingColumns).toContain('auction_sessions.state_version');
    expect(missingColJson.message).toContain('auction_sessions.state_version');

    // Restore column, then drop a check constraint -> MIGRATION_PENDING
    await db.execute(
      sql`ALTER TABLE auction_sessions ADD COLUMN state_version integer DEFAULT 1 NOT NULL`
    );
    await db.execute(
      sql`ALTER TABLE rooms DROP CONSTRAINT rooms_game_mode_check`
    );
    const pendingMigRes = await healthRoute(
      new NextRequest('http://localhost:3000/api/health?refresh=true')
    );
    expect(pendingMigRes.status).toBe(503);
    const pendingMigJson = await pendingMigRes.json();
    expect(pendingMigJson.readinessCode).toBe('DB_SCHEMA_OUTDATED');
    expect(pendingMigJson.diagnosticCategory).toBe('MIGRATION_PENDING');
    expect(pendingMigJson.message.toLowerCase()).toContain('migration');

    // 4. Missing DATABASE_URL -> DB_NOT_CONFIGURED (503)
    const prevDbUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    setTestDatabase(null);
    try {
      const noUrlRes = await healthRoute(
        new NextRequest('http://localhost:3000/api/health')
      );
      expect(noUrlRes.status).toBe(503);
      const noUrlJson = await noUrlRes.json();
      expect(noUrlJson.ok).toBe(false);
      expect(noUrlJson.database).toBe('unreachable');
      expect(noUrlJson.readinessCode).toBe('DB_NOT_CONFIGURED');
      expect(noUrlJson.diagnosticCategory).toBe('DB_NOT_CONFIGURED');
    } finally {
      setTestDatabase(db);
      if (prevDbUrl !== undefined) {
        process.env.DATABASE_URL = prevDbUrl;
      }
    }
  });

  it('2. POST /api/feedback validates input, persists feedback, and rejects malformed payloads', async () => {
    const badRes = await submitFeedbackRoute(
      new NextRequest('http://localhost:3000/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.10',
        },
        body: JSON.stringify({
          category: 'gameplay_bug',
          description: 'hi',
        }),
      })
    );
    expect(badRes.status).toBe(400);

    const goodRes = await submitFeedbackRoute(
      new NextRequest('http://localhost:3000/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.11',
        },
        body: JSON.stringify({
          category: 'ai_behaviour',
          description: 'Hard AI rival overbid slightly on a Set O bowler during final round.',
          roomCode: ' ab12cd ',
          gameMode: 'single_player',
        }),
      })
    );
    expect(goodRes.status).toBe(201);

    const created = await goodRes.json();
    expect(created.ok).toBe(true);
    expect(typeof created.feedbackId).toBe('string');

    const [stored] = await db
      .select()
      .from(userFeedback)
      .where(eq(userFeedback.id, created.feedbackId));

    expect(stored).toBeDefined();
    expect(stored.category).toBe('ai_behaviour');
    expect(stored.roomCode).toBe('AB12CD');
    expect(stored.gameMode).toBe('single_player');
    expect(stored.status).toBe('new');
  });

  it('3. Admin Ops API enforces authentication, aggregates telemetry, and triages feedback safely', async () => {
    // Reject unauthenticated read and write
    const unauthGet = await getAdminOpsRoute(
      new NextRequest('http://localhost:3000/api/admin/ops', { method: 'GET' })
    );
    expect(unauthGet.status).toBe(401);

    const unauthPatch = await patchAdminOpsRoute(
      new NextRequest('http://localhost:3000/api/admin/ops', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          feedbackId: '00000000-0000-4000-8000-000000000001',
          status: 'reviewed',
        }),
      })
    );
    expect(unauthPatch.status).toBe(401);

    // Create 1 multiplayer started auction
    const host = await createRoom({
      hostName: 'OpsHost',
      roomName: 'Launch Audit Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 15,
      bidIncrement: 0.1,
      franchiseId: 'mi',
    });
    const guest = await joinRoom({
      code: host.room.code,
      displayName: 'OpsGuest',
    });
    await selectFranchise(host.room.id, guest.participantId, 'csk');
    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);
    await startAuction(host.room.id, host.participantId);

    // Create 1 single-player session
    await createSinglePlayerSession({
      playerName: 'SoloOpsCaptain',
      franchiseId: 'rcb',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });

    // Record a sample AI error telemetry event safely (no PII / secret metadata)
    await recordGameplayEventSafe({
      eventType: 'ai_decision_error',
      severity: 'error',
      gameMode: 'single_player',
      aiDifficulty: 'medium',
      message: 'Synthetic AI test error for operations telemetry',
    });

    // Submit 1 feedback report
    const fbRes = await submitFeedbackRoute(
      new NextRequest('http://localhost:3000/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': '198.51.100.12',
        },
        body: JSON.stringify({
          category: 'suggestion',
          description: 'Please keep scoreboard shortcuts pinned on tablets.',
          gameMode: 'multiplayer',
        }),
      })
    );
    expect(fbRes.status).toBe(201);
    const { feedbackId } = await fbRes.json();

    const adminCookie = await loginAsAdminCookie();

    // Fetch operations overview
    const opsRes = await getAdminOpsRoute(
      new NextRequest('http://localhost:3000/api/admin/ops', {
        method: 'GET',
        headers: { cookie: adminCookie },
      })
    );
    expect(opsRes.status).toBe(200);
    const overview = await opsRes.json();

    expect(overview.health.ok).toBe(true);
    expect(overview.rooms.total).toBe(2);
    expect(overview.rooms.multiplayer).toBe(1);
    expect(overview.rooms.singlePlayer).toBe(1);
    expect(overview.auctions.total).toBe(2);
    expect(overview.auctions.active).toBe(2);
    expect(overview.telemetry.eventCounts.room_created).toBeGreaterThanOrEqual(1);
    expect(overview.telemetry.eventCounts.auction_started).toBe(2);
    expect(overview.telemetry.aiFailures).toBe(1);
    expect(overview.telemetry.recentErrors).toHaveLength(1);
    expect(overview.feedback).toHaveLength(1);
    expect(overview.feedback[0].id).toBe(feedbackId);

    // Triage feedback status
    const triageRes = await patchAdminOpsRoute(
      new NextRequest('http://localhost:3000/api/admin/ops', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie,
        },
        body: JSON.stringify({
          feedbackId,
          status: 'reviewed',
        }),
      })
    );
    expect(triageRes.status).toBe(200);
    const triaged = await triageRes.json();
    expect(triaged.feedback.status).toBe('reviewed');

    // Non-existent feedback ID returns 404
    const missingRes = await patchAdminOpsRoute(
      new NextRequest('http://localhost:3000/api/admin/ops', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          cookie: adminCookie,
        },
        body: JSON.stringify({
          feedbackId: '00000000-0000-4000-8000-000000000999',
          status: 'resolved',
        }),
      })
    );
    expect(missingRes.status).toBe(404);

    // Verify telemetry rows stored cleanly without session tokens
    const storedEvents = await db.select().from(gameplayEvents);
    expect(storedEvents.length).toBeGreaterThanOrEqual(4);
    for (const ev of storedEvents) {
      expect(JSON.stringify(ev.metadata ?? {})).not.toContain('ipl_guest');
    }
  });
});
