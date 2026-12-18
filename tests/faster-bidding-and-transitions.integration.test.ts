import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionSessions } from '@/db/schema';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { POST as spBidRoute } from '@/app/api/single-player/[code]/bid/route';
import {
  DEFAULT_TIMER_SECONDS,
  SOLD_SPOTLIGHT_DURATION_MS,
  UNSOLD_TRANSITION_DURATION_MS,
  calculateNextValidBid,
} from '@/lib/auction-rules';
import { mapSessionToAuctionStateSnapshot } from '@/lib/auction-mappers';
import { buildInitialDemoAuction } from '@/lib/demo-auction';
import { computeAiResponseSchedule } from '@/lib/ai/ai-scheduler';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  advanceNextPlayerInSession,
  completePoolIntroCountdownInSession,
  placeBidInSession,
  resolveCurrentLotInSession,
  startPoolIntroCountdownInSession,
} from '@/lib/services/auction-service';
import {
  createSinglePlayerSession,
  getSinglePlayerSessionState,
} from '@/lib/services/single-player-service';

describe('Faster Bidding & Player Result Transitions', () => {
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

  it('uses a 10-second default timer and exact 5s SOLD / 2.5s UNSOLD spotlight constants', async () => {
    expect(DEFAULT_TIMER_SECONDS).toBe(10);
    expect(SOLD_SPOTLIGHT_DURATION_MS).toBe(5000);
    expect(UNSOLD_TRANSITION_DURATION_MS).toBe(2500);

    const demo = buildInitialDemoAuction('DEMO10', 'csk');
    expect(demo.auction.timerDuration).toBe(10);
    expect(demo.auction.remainingSeconds).toBe(10);

    const created = await createSinglePlayerSession({
      playerName: 'FastPaceManager',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });

    const initialState = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    expect(initialState.session.auctionTimerDuration).toBe(10);
    expect(mapSessionToAuctionStateSnapshot(initialState.session).timerDuration).toBe(10);
  });

  it('keeps AI response times fast and staggered across franchise personalities within the 10s deadline', () => {
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const cfg = getAiConfigForDifficulty(difficulty);
      expect(cfg.responseDelayMaxMs).toBeLessThanOrEqual(1000);
    }

    const nowMs = Date.now();
    const timerExpiresAtMs = nowMs + 10_000;
    const quickFranchise = computeAiResponseSchedule('medium', {
      nowMs,
      timerExpiresAtMs,
      responseStyle: 'quick',
    });
    const deliberateFranchise = computeAiResponseSchedule('medium', {
      nowMs,
      timerExpiresAtMs,
      responseStyle: 'deliberate',
    });

    expect(quickFranchise.delayMs).toBeGreaterThanOrEqual(220);
    expect(quickFranchise.delayMs).toBeLessThanOrEqual(900);
    expect(deliberateFranchise.delayMs).toBeLessThanOrEqual(1050);

    // Tight remaining deadline (< 900ms) clamps AI response cleanly inside the window
    const tightSchedule = computeAiResponseSchedule('easy', {
      nowMs,
      timerExpiresAtMs: nowMs + 700,
      responseStyle: 'deliberate',
    });
    expect(tightSchedule.delayMs).toBeLessThanOrEqual(250);
  });

  it('allows valid consecutive bids including during final 3 seconds, resets 10s timer, prevents duplicate requestIds, and rejects expired bids', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'TimerManager',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });

    await startPoolIntroCountdownInSession(created.room.id, created.participantId);
    await completePoolIntroCountdownInSession(created.room.id);

    const activeState = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    const firstPlayer = activeState.session.currentPlayer!;
    const openingBid = firstPlayer.basePrice;

    // 1. Place opening bid cleanly
    const bid1 = await placeBidInSession(
      created.room.id,
      created.participantId,
      openingBid,
      { requestId: 'req-open-1' }
    );
    expect(bid1.ok).toBe(true);
    if (!bid1.ok || !bid1.session) throw new Error('Expected bid1 to succeed');
    expect(bid1.session.currentBid).toBe(openingBid);
    expect(bid1.session.stateVersion).toBeGreaterThan(activeState.session.stateVersion);

    // 2. Simulate rival AI bidding during final 3 seconds (2.2s remaining)
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() + 2200) })
      .where(eq(auctionSessions.id, created.session.id));

    const snapshotUrgent = mapSessionToAuctionStateSnapshot(
      (
        await getSinglePlayerSessionState(
          created.room.code,
          created.sessionToken
        )
      ).session
    );
    expect(snapshotUrgent.remainingSeconds).toBeLessThanOrEqual(3);
    expect(snapshotUrgent.hammerStage).toBe(2);

    const aiFranchise = activeState.session.franchises.find((f) => f.isAi)!;
    const secondAmount = calculateNextValidBid(openingBid, firstPlayer.basePrice);

    const bid2 = await placeBidInSession(
      created.room.id,
      aiFranchise.participantId,
      secondAmount,
      { requestId: 'req-urgent-ai-2' }
    );
    expect(bid2.ok).toBe(true);
    if (!bid2.ok || !bid2.session) throw new Error('Expected bid2 to succeed');
    expect(bid2.session.currentBid).toBe(secondAmount);

    // Verify timer reset to full 10 seconds after final-3s bid
    const remainingAfterResetMs =
      Date.parse(bid2.session.timerExpiresAt!) - Date.now();
    expect(remainingAfterResetMs).toBeGreaterThan(8500);
    expect(remainingAfterResetMs).toBeLessThanOrEqual(10_200);

    // 3. Human bids consecutively during final 3 seconds too (1.8s remaining)
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() + 1800) })
      .where(eq(auctionSessions.id, created.session.id));

    const thirdAmount = calculateNextValidBid(secondAmount, firstPlayer.basePrice);
    const bid3 = await placeBidInSession(
      created.room.id,
      created.participantId,
      thirdAmount,
      { requestId: 'req-urgent-human-3' }
    );
    expect(bid3.ok).toBe(true);
    if (!bid3.ok || !bid3.session) throw new Error('Expected bid3 to succeed');
    expect(bid3.session.currentBid).toBe(thirdAmount);
    expect(bid3.session.leadingFranchiseId).toBe('csk');

    // 4. Duplicate tap with same requestId is idempotent and does NOT duplicate bids
    const duplicateSameReq = await placeBidInSession(
      created.room.id,
      created.participantId,
      thirdAmount,
      { requestId: 'req-urgent-human-3' }
    );
    expect(duplicateSameReq.ok).toBe(true);
    if (!duplicateSameReq.ok || !duplicateSameReq.session) {
      throw new Error('Expected idempotent bid response');
    }
    expect(duplicateSameReq.session.currentBid).toBe(thirdAmount);
    expect(duplicateSameReq.session.recentBids).toHaveLength(3);

    // 5. Strict deadline enforcement: bid placed even 50ms AFTER timerExpiresAt must fail with TIMER_EXPIRED
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() - 50) })
      .where(eq(auctionSessions.id, created.session.id));

    const expiredBid = await placeBidInSession(
      created.room.id,
      aiFranchise.participantId,
      calculateNextValidBid(thirdAmount, firstPlayer.basePrice),
      { requestId: 'req-after-expiry' }
    );
    expect(expiredBid.ok).toBe(false);
    if (!expiredBid.ok) {
      expect(expiredBid.code).toBe('TIMER_EXPIRED');
    }
  });

  it('persists SOLD purse updates, UNSOLD Set O tracking, sequential next player, and session recovery', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'SpotlightTester',
      franchiseId: 'rcb',
      aiOpponentCount: 3,
      difficulty: 'hard',
      rulesAcknowledged: true,
    });

    await startPoolIntroCountdownInSession(created.room.id, created.participantId);
    await completePoolIntroCountdownInSession(created.room.id);

    const startState = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    const player1 = startState.session.currentPlayer!;
    const player1Idx = startState.session.players.findIndex(
      (p) => p.playerId === player1.playerId
    );
    const player2Expected = startState.session.players[player1Idx + 1];
    const player3Expected = startState.session.players[player1Idx + 2];

    // Compete on Player 1: user opens, AI counter-bids via AI turn processor
    await placeBidInSession(
      created.room.id,
      created.participantId,
      player1.basePrice,
      { requestId: 'req-p1-open' }
    );

    await db
      .update(auctionSessions)
      .set({ nextAiActionAt: new Date(Date.now() - 10) })
      .where(eq(auctionSessions.id, created.session.id));
    await processPendingAiTurnInSession(created.room.id);

    // Expire timer and resolve lot -> SOLD
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() - 20) })
      .where(eq(auctionSessions.id, created.session.id));
    const soldRes = await resolveCurrentLotInSession(created.room.id);
    expect(soldRes.ok).toBe(true);

    // Recover session mid-SOLD spotlight and verify persisted purse & player details
    const recoveredSold = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    const winnerFranchise = recoveredSold.session.franchises.find(
      (f) => f.franchiseId === recoveredSold.session.leadingFranchiseId
    )!;
    expect(winnerFranchise.playersPurchased).toBe(1);
    expect(winnerFranchise.remainingPurse).toBe(
      100 - recoveredSold.session.currentBid!
    );
    expect(recoveredSold.session.currentPlayer?.status).toBe('sold');
    expect(mapSessionToAuctionStateSnapshot(recoveredSold.session).status).toBe('SOLD');

    // Advance to Player 2 -> must not skip player2Expected
    const nextRes1 = await advanceNextPlayerInSession(
      created.room.id,
      created.participantId
    );
    expect(nextRes1.ok).toBe(true);

    const p2State = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    expect(p2State.session.status).toBe('active');
    expect(p2State.session.currentPlayer?.playerId).toBe(player2Expected.playerId);

    // Let Player 2 go UNSOLD and verify recovery + advance to Player 3 without skipping
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() - 20) })
      .where(eq(auctionSessions.id, created.session.id));
    const unsoldRes = await resolveCurrentLotInSession(created.room.id);
    expect(unsoldRes.ok).toBe(true);

    const recoveredUnsold = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    expect(recoveredUnsold.session.currentPlayer?.status).toBe('unsold');
    expect(mapSessionToAuctionStateSnapshot(recoveredUnsold.session).status).toBe(
      'UNSOLD'
    );

    await advanceNextPlayerInSession(created.room.id, created.participantId);
    const p3State = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    expect(p3State.session.status).toBe('active');
    expect(p3State.session.currentPlayer?.playerId).toBe(player3Expected.playerId);
  });

  it('confirms /bid compact fast-path under 500ms without 300-player bloat, prevents duplicate bids, and handles AI race cleanly', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'InstantBidTester',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });

    await startPoolIntroCountdownInSession(created.room.id, created.participantId);
    await completePoolIntroCountdownInSession(created.room.id);

    const startState = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    const player = startState.session.currentPlayer!;
    const cookieHeader = `${getRoomCookieName(created.room.code)}=${created.sessionToken}`;
    const openBid = player.basePrice;

    const bidStartMs = performance.now();
    const res1 = await spBidRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${created.room.code}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
        },
        body: JSON.stringify({
          expectedAmount: openBid,
          requestId: 'req-instant-1',
          compact: true,
        }),
      }),
      { params: Promise.resolve({ code: created.room.code }) }
    );
    const bidLatencyMs = performance.now() - bidStartMs;
    expect(res1.status).toBe(200);
    expect(bidLatencyMs).toBeLessThan(500);

    const json1 = await res1.json();
    expect(json1.ok).toBe(true);
    expect(json1.compact).toBe(true);
    expect(json1.session).toBeUndefined();
    expect(json1.delta.currentBid).toBe(openBid);
    expect(json1.delta.leadingFranchiseId).toBe('csk');
    expect(json1.delta.nextValidBid).toBe(
      calculateNextValidBid(openBid, player.basePrice)
    );
    expect(json1.delta.stateVersion).toBe(startState.session.stateVersion + 1);
    expect(json1.delta.nextAiActionAt).toBeTruthy();
    expect(json1.delta.activityItem.type).toBe('BID');

    // Purse must NOT be deducted while lot is still active
    const midLotState = await getSinglePlayerSessionState(
      created.room.code,
      created.sessionToken
    );
    const cskState = midLotState.session.franchises.find(
      (f) => f.franchiseId === 'csk'
    )!;
    expect(cskState.remainingPurse).toBe(100);
    expect(cskState.playersPurchased).toBe(0);

    // Duplicate rapid retry with same requestId returns deduplicated compact response
    const dupRes = await spBidRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${created.room.code}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
        },
        body: JSON.stringify({
          expectedAmount: openBid,
          requestId: 'req-instant-1',
          compact: true,
        }),
      }),
      { params: Promise.resolve({ code: created.room.code }) }
    );
    expect(dupRes.status).toBe(200);
    const dupJson = await dupRes.json();
    expect(dupJson.deduplicated).toBe(true);
    expect(dupJson.delta.currentBid).toBe(openBid);

    // AI counter-bids synchronously -> human stale bid at old amount is rejected with 409 STALE_BID
    await db
      .update(auctionSessions)
      .set({ nextAiActionAt: new Date(Date.now() - 10) })
      .where(eq(auctionSessions.id, created.session.id));
    await processPendingAiTurnInSession(created.room.id);

    const staleRes = await spBidRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${created.room.code}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
        },
        body: JSON.stringify({
          expectedAmount: openBid,
          requestId: 'req-stale-after-ai',
          compact: true,
        }),
      }),
      { params: Promise.resolve({ code: created.room.code }) }
    );
    expect(staleRes.status).toBe(409);
    const staleJson = await staleRes.json();
    expect(staleJson.code).toBe('STALE_BID');
  });
});
