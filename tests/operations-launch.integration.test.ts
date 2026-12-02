import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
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
    const res = await healthRoute();
    expect(res.status).toBe(200);

    const payload = await res.json();
    expect(payload.ok).toBe(true);
    expect(payload.status).toBe('healthy');
    expect(payload.database).toBe('connected');
    expect(payload.playersCount).toBe(300);
    expect(typeof payload.dbLatencyMs).toBe('number');
    expect(typeof payload.uptimeSec).toBe('number');
    expect(typeof payload.timestamp).toBe('string');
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
