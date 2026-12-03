import { count, desc, eq, inArray, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import {
  auctionPlayers,
  auctionSessions,
  gameplayEvents,
  players,
  rooms,
  userFeedback,
  type FeedbackCategory,
  type FeedbackStatus,
  type GameplayEventType,
} from '@/db/schema';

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

export async function getSystemHealthSummary(): Promise<{
  ok: boolean;
  status: 'healthy' | 'degraded';
  database: 'connected' | 'unreachable';
  dbLatencyMs: number;
  playersCount: number;
  uptimeSec: number;
  timestamp: string;
}> {
  const start = performance.now();
  try {
    const db = getDb();
    await db.execute(sql`SELECT 1`);
    const [playerRow] = await db.select({ total: count() }).from(players);
    return {
      ok: true,
      status: 'healthy',
      database: 'connected',
      dbLatencyMs: Number((performance.now() - start).toFixed(2)),
      playersCount: Number(playerRow?.total ?? 0),
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  } catch (err) {
    console.error(
      '[health] Database connectivity check failed:',
      err instanceof Error ? err.message : 'Database unreachable'
    );
    return {
      ok: false,
      status: 'degraded',
      database: 'unreachable',
      dbLatencyMs: Number((performance.now() - start).toFixed(2)),
      playersCount: 0,
      uptimeSec: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }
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
  const db = getDb();
  const health = await getSystemHealthSummary();

  const [
    allRooms,
    allSessions,
    soldCountRow,
    unsoldCountRow,
    recentErrors,
    recentFeedbackRows,
    eventAggregateRows,
  ] = await Promise.all([
    db
      .select({
        status: rooms.status,
        gameMode: rooms.gameMode,
      })
      .from(rooms),
    db
      .select({
        status: auctionSessions.status,
        gameMode: auctionSessions.gameMode,
        aiDifficulty: auctionSessions.aiDifficulty,
      })
      .from(auctionSessions),
    db
      .select({ total: count() })
      .from(auctionPlayers)
      .where(eq(auctionPlayers.status, 'sold')),
    db
      .select({ total: count() })
      .from(auctionPlayers)
      .where(eq(auctionPlayers.status, 'unsold')),
    db
      .select()
      .from(gameplayEvents)
      .where(inArray(gameplayEvents.severity, ['error', 'warn']))
      .orderBy(desc(gameplayEvents.createdAt))
      .limit(20),
    db
      .select()
      .from(userFeedback)
      .orderBy(desc(userFeedback.createdAt))
      .limit(30),
    db
      .select({
        eventType: gameplayEvents.eventType,
        total: count(),
      })
      .from(gameplayEvents)
      .groupBy(gameplayEvents.eventType),
  ]);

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
