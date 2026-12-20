import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { eq, and, gte, lte, asc } from 'drizzle-orm';
import { getDb } from '@/db';
import { auctionEvents, auctionSessions } from '@/db/schema';
import { handleApiError } from '@/lib/api/route-helpers';
import {
  authenticateRoomParticipant,
  RoomServiceError,
} from '@/lib/services/room-service';
import { getSessionTokenFromRequest } from '@/lib/api/route-helpers';

const SESSION_BATCH_LIMIT = 100;

const querySchema = z.object({
  sessionId: z.string().uuid(),
  roomCode: z.string().min(3).max(32),
  fromSequence: z.string().regex(/^\d+$/).transform(Number),
  toSequence: z.string().regex(/^\d+$/).transform(Number).optional(),
});

function transformEventForClient(row: typeof auctionEvents.$inferSelect) {
  return {
    eventId: row.id,
    sequenceNumber: row.sequenceNumber,
    type: row.eventType,
    playerId: row.playerId,
    playerName: row.playerName,
    franchiseId: row.franchiseId,
    participantId: row.participantId,
    actorName: row.actorName,
    isAi: row.isAi,
    previousAmount: row.previousAmount ? parseFloat(row.previousAmount as unknown as string) : null,
    amount: row.amount ? parseFloat(row.amount as unknown as string) : null,
    sequenceInLot: row.sequenceInLot,
    message: row.message,
    metadata: row.metadata,
  };
}

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const sessionId = url.searchParams.get('sessionId');
    const roomCode = url.searchParams.get('roomCode');
    const fromSequence = url.searchParams.get('fromSequence');
    const toSequence = url.searchParams.get('toSequence');

    const parsed = querySchema.safeParse({
      sessionId,
      roomCode,
      fromSequence,
      toSequence,
    });

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message || 'Invalid query parameters',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      );
    }

    const { sessionId: validSessionId, roomCode: validRoomCode, fromSequence: validFrom, toSequence: validTo } = parsed.data;

    const sessionToken = getSessionTokenFromRequest(request, validRoomCode);

    const { room } = await authenticateRoomParticipant(
      validRoomCode,
      sessionToken
    );

    const db = getDb();

    const auctionSessionWithRoom = await db
      .select({
        session: auctionSessions,
      })
      .from(auctionSessions)
      .where(
        and(
          eq(auctionSessions.id, validSessionId),
          eq(auctionSessions.roomId, room.id)
        )
      )
      .limit(1);

    if (auctionSessionWithRoom.length === 0) {
      throw new RoomServiceError(
        'AUCTION_NOT_FOUND',
        'Auction session not found or access denied.',
        404
      );
    }

    const session = auctionSessionWithRoom[0].session;

    const whereClause = validTo
      ? and(
          eq(auctionEvents.auctionSessionId, validSessionId),
          gte(auctionEvents.sequenceNumber, validFrom),
          lte(auctionEvents.sequenceNumber, validTo)
        )
      : and(
          eq(auctionEvents.auctionSessionId, validSessionId),
          gte(auctionEvents.sequenceNumber, validFrom)
        );

    const events = await db
      .select()
      .from(auctionEvents)
      .where(whereClause)
      .orderBy(asc(auctionEvents.sequenceNumber))
      .limit(SESSION_BATCH_LIMIT);

    const clientEvents = events.map(transformEventForClient);

    return NextResponse.json({
      events: clientEvents,
      nextSequence: session.nextEventSequence,
      roomCode: room.code,
    });
  } catch (err) {
    return handleApiError(err);
  }
}