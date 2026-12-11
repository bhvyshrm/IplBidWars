import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import {
  auctionFranchiseStates,
  auctionPlayers,
  auctionSessions,
} from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import { POST as createSpSessionRoute } from '@/app/api/single-player/sessions/route';
import { POST as spBidRoute } from '@/app/api/single-player/[code]/bid/route';
import { POST as spPassRoute } from '@/app/api/single-player/[code]/pass/route';
import { POST as spResolveRoute } from '@/app/api/single-player/[code]/resolve/route';
import { POST as spNextRoute } from '@/app/api/single-player/[code]/next/route';
import { GET as getSpSessionRoute } from '@/app/api/single-player/[code]/route';

describe('Phase 9 Play Against Computer Full End-to-End Scenario', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;

  beforeEach(async () => {
    const setup = await setupTestDatabase();
    db = setup.db;
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    await cleanupDb();
  });

  it('executes full 5-AI Medium session: create -> AI turn -> human bid -> AI response -> resolve -> purse/allocation -> next lot -> unsold lot', async () => {
    // 1–6. Create & start a computer auction: human CSK vs 5 AI opponents on Medium difficulty
    const createRes = await createSpSessionRoute(
      new NextRequest('http://localhost:3000/api/single-player/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'E2EManager',
          franchiseId: 'csk',
          aiOpponentCount: 5,
          difficulty: 'medium',
          rulesAcknowledged: true,
        }),
      })
    );
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const roomCode = created.room.code as string;
    const roomId = created.room.id as string;
    const sessionId = created.session.id as string;

    const cookieObj = created.room
      ? createRes.cookies.get(getRoomCookieName(roomCode))
      : undefined;
    expect(cookieObj).toBeDefined();
    const cookieHeader = `${getRoomCookieName(roomCode)}=${cookieObj!.value}`;

    expect(created.session.status).toBe('active');
    expect(created.session.aiDifficulty).toBe('medium');
    expect(created.session.humanFranchiseId).toBe('csk');
    expect(created.session.franchises).toHaveLength(6);
    expect(created.session.totalPlayers).toBe(300);

    // 7–8. Inspect first active player and let an AI opponent make an initial decision
    const firstLotId = created.session.currentPlayer.playerId as string;
    expect(created.session.currentPlayer.sequenceNumber).toBe(1);

    const firstAiTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(firstAiTurn.ok).toBe(true);
    if (!firstAiTurn.ok) throw new Error(firstAiTurn.error);
    expect(firstAiTurn.acted).toBe(true);
    expect(['AI_BID', 'AI_PASS']).toContain(firstAiTurn.reason);

    // 9. Place a human bid (if human isn't already leading and lot is active)
    const bidAmount = firstAiTurn.session.currentBid
      ? firstAiTurn.session.currentBid +
        (firstAiTurn.session.currentBid < 1 ? 0.1 : 0.25)
      : firstAiTurn.session.currentPlayer!.basePrice;

    const humanBidRes = await spBidRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${roomCode}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          cookie: cookieHeader,
        },
        body: JSON.stringify({
          expectedAmount: Number(bidAmount.toFixed(2)),
        }),
      }),
      { params: Promise.resolve({ code: roomCode }) }
    );
    expect(humanBidRes.status).toBe(200);
    const humanBidJson = await humanBidRes.json();
    expect(humanBidJson.auction.leadingFranchiseId).toBe('csk');

    // 10. Allow at least one AI to respond with a bid or pass
    const aiResponse = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(aiResponse.ok).toBe(true);
    if (!aiResponse.ok) throw new Error(aiResponse.error);
    expect(aiResponse.acted).toBe(true);
    expect(['AI_BID', 'AI_PASS', 'LOT_RESOLVED']).toContain(aiResponse.reason);

    // 11. Complete bidding process on lot #1
    let resolvedJson: {
      auction: {
        status: string;
        leadingFranchiseId: string | null;
        currentBid: number | null;
      };
      resolvedOutcome?: {
        type: 'SOLD' | 'UNSOLD';
        winningFranchiseId?: string;
        price: number;
      };
    };

    if (aiResponse.reason === 'LOT_RESOLVED') {
      resolvedJson = {
        auction: {
          status: aiResponse.session.status === 'active' ? 'SOLD' : aiResponse.session.status,
          leadingFranchiseId: aiResponse.session.leadingFranchiseId,
          currentBid: aiResponse.session.currentBid,
        },
        resolvedOutcome: aiResponse.resolvedOutcome,
      };
    } else {
      const resolveRes = await spResolveRoute(
        new NextRequest(
          `http://localhost:3000/api/single-player/${roomCode}/resolve`,
          {
            method: 'POST',
            headers: { cookie: cookieHeader },
            body: '{}',
          }
        ),
        { params: Promise.resolve({ code: roomCode }) }
      );
      expect(resolveRes.status).toBe(200);
      resolvedJson = await resolveRes.json();
    }

    // 12–15. Verify winning team, final price, purse deduction, and player allocation
    expect(resolvedJson.resolvedOutcome?.type).toBe('SOLD');
    const winnerId = resolvedJson.resolvedOutcome!.winningFranchiseId!;
    const finalPrice = resolvedJson.resolvedOutcome!.price;
    expect(finalPrice).toBeGreaterThan(0);

    const [winnerState] = await db
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.auctionSessionId, sessionId));
    expect(winnerState).toBeDefined();

    const allFranchiseStates = await db
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.auctionSessionId, sessionId));
    const winningRow = allFranchiseStates.find(
      (f) => f.franchiseId === winnerId
    )!;
    expect(winningRow.playersPurchased).toBe(1);
    expect(winningRow.remainingSquadSlots).toBe(24);
    expect(winningRow.spentInr).toBeGreaterThan(0);
    expect(winningRow.remainingPurseInr + winningRow.spentInr).toBe(
      winningRow.initialPurseInr
    );

    const [soldLot] = await db
      .select()
      .from(auctionPlayers)
      .where(eq(auctionPlayers.auctionSessionId, sessionId));
    expect(soldLot).toBeDefined();

    // Re-read via GET to verify reload persistence
    const reloadRes = await getSpSessionRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${roomCode}`, {
        method: 'GET',
        headers: { cookie: cookieHeader },
      }),
      { params: Promise.resolve({ code: roomCode }) }
    );
    expect(reloadRes.status).toBe(200);
    const reloadJson = await reloadRes.json();
    const reloadedLot1 = reloadJson.session.players.find(
      (p: { playerId: string }) => p.playerId === firstLotId
    );
    expect(reloadedLot1.status).toBe('sold');
    expect(reloadedLot1.winningFranchiseId).toBe(winnerId);

    // 16. Advance to next player and test an UNSOLD lot (nobody bids)
    const nextRes = await spNextRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${roomCode}/next`, {
        method: 'POST',
        headers: { cookie: cookieHeader },
        body: '{}',
      }),
      { params: Promise.resolve({ code: roomCode }) }
    );
    expect(nextRes.status).toBe(200);
    const nextJson = await nextRes.json();
    expect(nextJson.auction.status).toBe('ACTIVE');
    expect(nextJson.session.currentPlayer.sequenceNumber).toBe(2);
    const secondLotId = nextJson.session.currentPlayer.playerId as string;
    expect(secondLotId).not.toBe(firstLotId);

    // Clear AI schedule on lot #2 and have human + all 5 AIs pass with zero bids
    await db
      .update(auctionSessions)
      .set({ nextAiActionAt: null, aiPendingFranchiseId: null })
      .where(eq(auctionSessions.id, sessionId));

    const humanPassRes = await spPassRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${roomCode}/pass`, {
        method: 'POST',
        headers: { cookie: cookieHeader },
        body: '{}',
      }),
      { params: Promise.resolve({ code: roomCode }) }
    );
    expect(humanPassRes.status).toBe(200);

    // Resolve lot #2 with no bids -> UNSOLD with zero purse deductions
    const unsoldResolveRes = await spResolveRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${roomCode}/resolve`,
        {
          method: 'POST',
          headers: { cookie: cookieHeader },
          body: '{}',
        }
      ),
      { params: Promise.resolve({ code: roomCode }) }
    );
    expect(unsoldResolveRes.status).toBe(200);
    const unsoldJson = await unsoldResolveRes.json();
    expect(unsoldJson.resolvedOutcome?.type).toBe('UNSOLD');
    expect(unsoldJson.resolvedOutcome?.price).toBe(0);
    expect(unsoldJson.auction.status).toBe('UNSOLD');

    const afterUnsoldStates = await db
      .select()
      .from(auctionFranchiseStates)
      .where(eq(auctionFranchiseStates.auctionSessionId, sessionId));
    const totalSpentAfter = afterUnsoldStates.reduce(
      (sum, f) => sum + f.spentInr,
      0
    );
    expect(totalSpentAfter).toBe(winningRow.spentInr);
  });
});
