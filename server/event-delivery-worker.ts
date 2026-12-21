/**
 * Event Delivery Worker for PHASE_6B durable event persistence.
 *
 * Polls PostgreSQL for undelivered auction events using FOR UPDATE SKIP LOCKED
 * to safely claim events for atomic delivery. Broadcasts events via Socket.IO
 * HTTP endpoint and marks them as delivered on success.
 */

import { eq, inArray } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { type AppDatabase, runDbOperation } from '@/db';
import {
  auctionEvents,
  auctionSessions,
  type AuctionEventRow,
} from '@/db/schema';
import { emitInternalRoomEvent } from '@/lib/realtime/internal-emit';

const POLL_INTERVAL_MS = 1000;
const BATCH_SIZE = 50;
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 1000;

interface EventDeliveryTask {
  eventId: string;
  auctionSessionId: string;
  roomId: string | null;
  eventType: string;
  sequenceNumber: number;
  playerId: string | null;
  playerName: string | null;
  franchiseId: string | null;
  participantId: string | null;
  actorName: string | null;
  isAi: boolean;
  previousAmount: number | null;
  amount: number | null;
  sequenceInLot: number | null;
  message: string;
  metadata: Record<string, unknown> | null;
}

function calculateBackoff(attempt: number): number {
  return Math.min(BASE_BACKOFF_MS * 2 ** attempt, 30000);
}

async function claimUndeliveredEvents(db: AppDatabase): Promise<EventDeliveryTask[]> {
  const result = await db.execute(sql`
    SELECT * FROM auction_events
    WHERE is_delivered = false
    ORDER BY created_at
    LIMIT ${BATCH_SIZE}
    FOR UPDATE SKIP LOCKED
  `);

  const events = (result.rows ?? []) as AuctionEventRow[];

  if (events.length === 0) {
    return [];
  }

  const auctionSessionIds = [...new Set(events.map((e) => e.auctionSessionId))] as string[];

  const sessionToRoom = await db
    .select({
      sessionId: auctionSessions.id,
      roomId: auctionSessions.roomId,
    })
    .from(auctionSessions)
    .where(inArray(auctionSessions.id, auctionSessionIds));

  const roomMap = new Map(
    sessionToRoom.map((s) => [s.sessionId, s.roomId])
  );

  return events.map((event) => ({
    eventId: event.id,
    auctionSessionId: event.auctionSessionId,
    roomId: roomMap.get(event.auctionSessionId) ?? null,
    eventType: event.eventType,
    sequenceNumber: event.sequenceNumber,
    playerId: event.playerId,
    playerName: event.playerName,
    franchiseId: event.franchiseId,
    participantId: event.participantId,
    actorName: event.actorName,
    isAi: event.isAi,
    previousAmount: typeof event.previousAmount === 'string'
      ? parseFloat(event.previousAmount)
      : event.previousAmount,
    amount: typeof event.amount === 'string'
      ? parseFloat(event.amount)
      : event.amount,
    sequenceInLot: event.sequenceInLot,
    message: event.message,
    metadata: event.metadata as Record<string, unknown> | null,
  }));
}

async function markEventDelivered(
  db: AppDatabase,
  eventId: string
): Promise<void> {
  await db
    .update(auctionEvents)
    .set({
      isDelivered: true,
      deliveredAt: new Date(),
    })
    .where(eq(auctionEvents.id, eventId));
}

async function deliverEvent(event: EventDeliveryTask): Promise<boolean> {
  if (!event.roomId) {
    return false;
  }

  const payload: Record<string, unknown> = {};

  if (event.auctionSessionId) {
    payload.auction_session_id = event.auctionSessionId;
  }
  payload.event_type = event.eventType;
  payload.sequence_number = event.sequenceNumber;
  if (event.playerId) payload.player_id = event.playerId;
  if (event.playerName) payload.player_name = event.playerName;
  if (event.franchiseId) payload.franchise_id = event.franchiseId;
  if (event.participantId) payload.participant_id = event.participantId;
  if (event.actorName) payload.actor_name = event.actorName;
  payload.is_ai = event.isAi;
  if (event.previousAmount !== null && event.previousAmount !== undefined) {
    payload.previous_amount = event.previousAmount;
  }
  if (event.amount !== null && event.amount !== undefined) {
    payload.amount = event.amount;
  }
  if (event.sequenceInLot !== null && event.sequenceInLot !== undefined) {
    payload.sequence_in_lot = event.sequenceInLot;
  }
  payload.message = event.message;
  if (event.metadata) {
    payload.metadata = event.metadata;
  }

  try {
    await emitInternalRoomEvent(event.roomId, 'auction_event', payload);
    return true;
  } catch (err) {
    console.warn('[event-delivery-worker] Failed to deliver event:', err);
    return false;
  }
}

async function processDeliveryBatch(
  db: AppDatabase,
  attempt: number
): Promise<void> {
  const events = await claimUndeliveredEvents(db);

  for (const event of events) {
    let success = false;
    let retryAttempt = 0;

    while (!success && retryAttempt < MAX_RETRIES) {
      try {
        success = await deliverEvent(event);
        if (!success) {
          throw new Error('Delivery returned false');
        }
        if (retryAttempt > 0) {
          const backoff = calculateBackoff(retryAttempt - 1);
          await new Promise((resolve) => setTimeout(resolve, backoff));
        }
      } catch (err) {
        retryAttempt++;
        if (retryAttempt >= MAX_RETRIES) {
          console.error(
            `[event-delivery-worker] Event ${event.eventId} failed after ${retryAttempt} attempts`
          );
          break;
        }
        const backoff = calculateBackoff(retryAttempt - 1);
        await new Promise((resolve) => setTimeout(resolve, backoff));
      }
    }

    if (success) {
      await markEventDelivered(db, event.eventId);
    }
  }
}

let workerInterval: NodeJS.Timeout | null = null;

export function startEventDeliveryWorker(): void {
  if (workerInterval !== null) {
    console.log('[event-delivery-worker] Worker already running');
    return;
  }

  if (process.env.NODE_ENV === 'test') {
    console.log('[event-delivery-worker] Skipping start in test environment');
    return;
  }

  console.log('[event-delivery-worker] Starting event delivery worker');

  workerInterval = setInterval(async () => {
    try {
      await runDbOperation(async (db) => {
        await processDeliveryBatch(db, 0);
      }, {
        operationName: 'event-delivery-worker-poll',
        maxAttempts: MAX_RETRIES,
        baseDelayMs: 100,
      });
    } catch (err) {
      console.error('[event-delivery-worker] Unexpected error during batch processing:', err);
    }
  }, POLL_INTERVAL_MS);
}

export function stopEventDeliveryWorker(): void {
  if (workerInterval !== null) {
    clearInterval(workerInterval);
    workerInterval = null;
    console.log('[event-delivery-worker] Worker stopped');
  }
}