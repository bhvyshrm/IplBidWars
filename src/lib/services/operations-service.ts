import { count, desc, eq, inArray } from 'drizzle-orm';
import { getDb, runDbOperation } from '@/db';
import type { DbHealthStatus } from '@/lib/db/resilience';
import {
  auctionPlayers,
  auctionSessions,
  gameplayEvents,
  rooms,
  userFeedback,
  type FeedbackCategory,
  type FeedbackStatus,
  type GameplayEventType,
} from '@/db/schema';
import {
  getNeonBranchMetadata,
  isNeonStorageConfigured,
  NEON_UPLOADS_BUCKET,
} from '@/lib/neon-env';
import {
  validateDatabaseReadiness,
  type DatabaseDiagnosticCategory,
  type DatabaseIdentity,
  type DatabaseReadinessCode,
  type ValidateDatabaseReadinessOptions,
} from '@/lib/services/db-readiness';

export interface RecordGameplayEventInput {
  eventType: GameplayEventType;
  gameMode?: string | null;
  aiDifficulty?: string | null;
  aiOpponentCount?: number | null;
  roomId?: string | null;
  auctionSessionId?: string | null;
  severity?: 'info' | 'warn' | 'error';
  message: string;
  metadata?: Record<string, unknown> | null;
}

/**
 * Privacy-conscious, fail-safe operational event logger.
 * Never throws or blocks primary auction/API execution.
 */
export async function recordGameplayEventSafe(
  input: RecordGameplayEventInput
): Promise<void> {
  const severity = input.severity ?? 'info';
  const line = `[ops] event=${input.eventType} severity=${severity} mode=${input.gameMode ?? '-'} diff=${input.aiDifficulty ?? '-'} room=${input.roomId ?? '-'} session=${input.auctionSessionId ?? '-'} msg=${input.message}`;
  if (severity === 'error') {
    console.error(line);
  } else if (severity === 'warn') {
    console.warn(line);
  } else if (process.env.NODE_ENV !== 'test') {
    console.info(line);
  }

  try {
    const db = getDb();
    await db.insert(gameplayEvents).values({
      eventType: input.eventType,
      gameMode: input.gameMode ?? null,
      aiDifficulty: input.aiDifficulty ?? null,
      aiOpponentCount:
        typeof input.aiOpponentCount === 'number' ? input.aiOpponentCount : null,
      roomId: input.roomId ?? null,
      auctionSessionId: input.auctionSessionId ?? null,
      severity,
      message: input.message.slice(0, 290),
      metadata: input.metadata ?? null,
    });
  } catch (err) {
    console.warn(
      '[ops] Failed to persist gameplay event:',
      err instanceof Error ? err.message : 'Telemetry write skipped'
    );
  }
}

export async function getSystemHealthSummary(
  options?: ValidateDatabaseReadinessOptions
): Promise<{
  ok: boolean;
  status: 'healthy' | 'degraded';
  dbStatus: DbHealthStatus;
  retryable: boolean;
  coldStartRecovered: boolean;
  retryAttempts: number;
  readinessCode: DatabaseReadinessCode;
  diagnosticCategory: DatabaseDiagnosticCategory;
  database: 'connected' | 'unreachable';
  databaseIdentity: DatabaseIdentity;
  schemaReady: boolean;
  migrationReady: boolean | null;
  playerPoolReady: boolean;
  missingTablesCount: number;
  missingColumnsCount: number;
  missingTables: string[];
  missingColumns: string[];
  appliedMigrationsCount: number | null;
  expectedMigrationsCount: number | null;
  pendingMigrationsCount: number | null;
  dbLatencyMs: number;
  playersCount: number;
  availablePlayersCount: number;
  neonBranch: string | null;
  objectStorage: {
    configured: boolean;
    bucket: string;
  };
  config: {
    sessionSecretConfigured: boolean;
    internalApiSecretConfigured: boolean;
    socketPublicUrlConfigured: boolean;
    socketInternalUrlConfigured: boolean;
  };
  cached: boolean;
  checkedAt: string;
  message: string;
  uptimeSec: number;
  timestamp: string;
}> {
  const report = await validateDatabaseReadiness(undefined, options);
  const branch = getNeonBranchMetadata();
  const config = {
    sessionSecretConfigured: Boolean(
      process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ),
    internalApiSecretConfigured: Boolean(
      process.env.INTERNAL_API_SECRET &&
        process.env.INTERNAL_API_SECRET.trim().length >= 16
    ),
    socketPublicUrlConfigured: Boolean(
      process.env.NEXT_PUBLIC_SOCKET_URL?.trim()
    ),
    socketInternalUrlConfigured: Boolean(
      process.env.SOCKET_SERVER_INTERNAL_URL?.trim()
    ),
  };
  const missingSessionSecretInProd =
    process.env.NODE_ENV === 'production' && !config.sessionSecretConfigured;
  const ok = missingSessionSecretInProd ? false : report.ok;
  const status: 'healthy' | 'degraded' = ok ? report.status : 'degraded';
  const message = missingSessionSecretInProd
    ? report.ok
      ? 'SESSION_SECRET is missing or shorter than 16 characters in production.'
      : `${report.message} SESSION_SECRET is missing or shorter than 16 characters in production.`
    : report.message;

  return {
    ok,
    status,
    dbStatus: report.dbStatus,
    retryable: report.retryable,
    coldStartRecovered: report.coldStartRecovered,
    retryAttempts: report.retryAttempts,
    readinessCode: report.readinessCode,
    diagnosticCategory: report.diagnosticCategory,
    database: report.database,
    databaseIdentity: report.databaseIdentity,
    schemaReady: report.schemaReady,
    migrationReady: report.migrationReady,
    playerPoolReady: report.playerPoolReady,
    missingTablesCount: report.missingTables.length,
    missingColumnsCount: report.missingColumns.length,
    missingTables: report.missingTables.slice(0, 20),
    missingColumns: report.missingColumns
      .slice(0, 20)
      .map((c) => `${c.table}.${c.column}`),
    appliedMigrationsCount: report.appliedMigrationsCount,
    expectedMigrationsCount: report.expectedMigrationsCount,
    pendingMigrationsCount: report.pendingMigrationsCount,
    dbLatencyMs: report.dbLatencyMs,
    playersCount: report.playersCount,
    availablePlayersCount: report.availablePlayersCount,
    neonBranch: branch.branchName,
    objectStorage: {
      configured: isNeonStorageConfigured(),
      bucket: NEON_UPLOADS_BUCKET,
    },
    config,
    cached: report.cached,
    checkedAt: report.checkedAt,
    message,
    uptimeSec: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  };
}

export async function submitUserFeedback(input: {
  category: FeedbackCategory;
  description: string;
  roomCode?: string | null;
  gameMode?: string | null;
}): Promise<{ id: string; createdAt: string }> {
  const db = getDb();
  const cleanCode = input.roomCode
    ? input.roomCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)
    : null;

  const [created] = await db
    .insert(userFeedback)
    .values({
      category: input.category,
      description: input.description.trim(),
      roomCode: cleanCode || null,
      gameMode: input.gameMode ?? null,
      status: 'new',
    })
    .returning();

  return {
    id: created.id,
    createdAt: created.createdAt.toISOString(),
  };
}

export async function updateFeedbackStatus(
  feedbackId: string,
  status: FeedbackStatus
): Promise<{ id: string; status: string } | null> {
  const db = getDb();
  const [updated] = await db
    .update(userFeedback)
    .set({ status })
    .where(eq(userFeedback.id, feedbackId))
    .returning({ id: userFeedback.id, status: userFeedback.status });

  return updated ?? null;
}

export async function getAdminOperationsOverview() {
  const health = await getSystemHealthSummary();

  if (!health.schemaReady) {
    return {
      health,
      rooms: { total: 0, active: 0, multiplayer: 0, singlePlayer: 0 },
      auctions: {
        total: 0,
        active: 0,
        completed: 0,
        totalPlayersSold: 0,
        totalPlayersUnsold: 0,
      },
      telemetry: {
        eventCounts: {},
        aiFailures: 0,
        applicationErrors: 0,
        recentErrors: [],
      },
      feedback: [],
    };
  }

  const [
    allRooms,
    allSessions,
    soldCountRow,
    unsoldCountRow,
    recentErrors,
    recentFeedbackRows,
    eventAggregateRows,
  ] = await runDbOperation(
    (dbClient) =>
      Promise.all([
        dbClient
          .select({
            status: rooms.status,
            gameMode: rooms.gameMode,
          })
          .from(rooms),
        dbClient
          .select({
            status: auctionSessions.status,
            gameMode: auctionSessions.gameMode,
            aiDifficulty: auctionSessions.aiDifficulty,
          })
          .from(auctionSessions),
        dbClient
          .select({ total: count() })
          .from(auctionPlayers)
          .where(eq(auctionPlayers.status, 'sold')),
        dbClient
          .select({ total: count() })
          .from(auctionPlayers)
          .where(eq(auctionPlayers.status, 'unsold')),
        dbClient
          .select()
          .from(gameplayEvents)
          .where(inArray(gameplayEvents.severity, ['error', 'warn']))
          .orderBy(desc(gameplayEvents.createdAt))
          .limit(20),
        dbClient
          .select()
          .from(userFeedback)
          .orderBy(desc(userFeedback.createdAt))
          .limit(30),
        dbClient
          .select({
            eventType: gameplayEvents.eventType,
            total: count(),
          })
          .from(gameplayEvents)
          .groupBy(gameplayEvents.eventType),
      ]),
    { operationName: 'admin-ops-overview' }
  );

  const activeRoomsCount = allRooms.filter((r) => r.status !== 'completed').length;
  const multiplayerRoomsCount = allRooms.filter(
    (r) => r.gameMode !== 'single_player'
  ).length;
  const singlePlayerRoomsCount = allRooms.filter(
    (r) => r.gameMode === 'single_player'
  ).length;

  const activeAuctionsCount = allSessions.filter(
    (s) => s.status === 'active' || s.status === 'paused' || s.status === 'set_completed'
  ).length;
  const completedAuctionsCount = allSessions.filter(
    (s) => s.status === 'completed'
  ).length;

  const eventCounts: Record<string, number> = {};
  for (const row of eventAggregateRows) {
    eventCounts[row.eventType] = Number(row.total);
  }

  return {
    health,
    rooms: {
      total: allRooms.length,
      active: activeRoomsCount,
      multiplayer: multiplayerRoomsCount,
      singlePlayer: singlePlayerRoomsCount,
    },
    auctions: {
      total: allSessions.length,
      active: activeAuctionsCount,
      completed: completedAuctionsCount,
      totalPlayersSold: Number(soldCountRow[0]?.total ?? 0),
      totalPlayersUnsold: Number(unsoldCountRow[0]?.total ?? 0),
    },
    telemetry: {
      eventCounts,
      aiFailures: eventCounts.ai_decision_error ?? 0,
      applicationErrors: eventCounts.application_error ?? 0,
      recentErrors: recentErrors.map((e) => ({
        id: e.id,
        eventType: e.eventType,
        severity: e.severity,
        gameMode: e.gameMode,
        aiDifficulty: e.aiDifficulty,
        roomId: e.roomId,
        auctionSessionId: e.auctionSessionId,
        message: e.message,
        createdAt: e.createdAt.toISOString(),
      })),
    },
    feedback: recentFeedbackRows.map((f) => ({
      id: f.id,
      category: f.category,
      description: f.description,
      roomCode: f.roomCode,
      gameMode: f.gameMode,
      status: f.status,
      createdAt: f.createdAt.toISOString(),
    })),
  };
}
