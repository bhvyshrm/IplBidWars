import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionFranchiseStates, auctionSessions, players } from '@/db/schema';
import { calculateNextValidBid, croresToInr } from '@/lib/auction-rules';
import { getRoomCookieName } from '@/lib/auth/guest-session';
import { decideAiAction } from '@/lib/ai/decision-engine';
import { getAiConfigForDifficulty } from '@/lib/ai/ai-config';
import type { AiFranchiseContext, AiPublicPlayerView } from '@/lib/ai/ai-types';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';
import {
  advanceNextPlayerInSession,
  getAuctionSessionByRoomId,
  passLotInSession,
  placeBidInSession,
  resolveCurrentLotInSession,
  setPausedInSession,
} from '@/lib/services/auction-service';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  selectFranchise,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import { POST as createSpSessionRoute } from '@/app/api/single-player/sessions/route';
import { POST as spBidRoute } from '@/app/api/single-player/[code]/bid/route';
import { POST as spAiTickRoute } from '@/app/api/single-player/[code]/ai-tick/route';

describe('Phase 2 Basic AI Auction Engine & Simulations', () => {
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

  const samplePlayer: AiPublicPlayerView = {
    playerId: '00000000-0000-0000-0000-000000000001',
    fullName: 'Test Star Batter',
    setCode: 'A',
    priceTier: 'Premium',
    primaryRole: 'Batter',
    isCapped: true,
    isOverseas: false,
    basePriceCrores: 2.0,
    basePriceInr: 20_000_000,
  };

  function makeAiContext(
    overrides: Partial<AiFranchiseContext> = {}
  ): AiFranchiseContext {
    return {
      franchiseId: 'mi',
      shortName: 'MI',
      participantId: '00000000-0000-0000-0000-000000000010',
      aiIdentifier: 'ai-1-mi',
      difficulty: 'medium',
      participantStatus: 'active',
      remainingPurseInr: 1_000_000_000,
      initialPurseInr: 1_000_000_000,
      playersPurchased: 0,
      remainingSquadSlots: 25,
      overseasCount: 0,
      ...overrides,
    };
  }

  it('decision engine: AI bids on eligible player, passes above max willingness, and respects purse/squad/overseas limits', () => {
    const ai = makeAiContext();
    const config = getAiConfigForDifficulty('medium');

    // 1. Eligible at base price ₹2 Cr
    const openDecision = decideAiAction(
      samplePlayer,
      ai,
      {
        currentBidCrores: null,
        currentBidInr: null,
        leadingFranchiseId: null,
        passedFranchiseIds: [],
        nextValidBidCrores: 2.0,
        nextValidBidInr: 20_000_000,
      },
      { interestThreshold: 10, maxWillingnessMultiplier: 2.5 }
    );
    expect(openDecision.action).toBe('BID');
    expect(openDecision.nextValidBidInr).toBeLessThanOrEqual(
      openDecision.evaluation.maxWillingnessInr
    );

    // 2. Never exceeds max willingness to pay
    const overMaxInr = openDecision.evaluation.maxWillingnessInr + 2_500_000;
    const overMaxDecision = decideAiAction(
      samplePlayer,
      ai,
      {
        currentBidCrores: 4.75,
        currentBidInr: 47_500_000,
        leadingFranchiseId: 'csk',
        passedFranchiseIds: [],
        nextValidBidCrores: overMaxInr / 10_000_000,
        nextValidBidInr: overMaxInr,
      },
      { interestThreshold: 10, maxWillingnessMultiplier: 2.5 }
    );
    expect(overMaxDecision.action).toBe('PASS');
    expect(overMaxDecision.eligibility.reasonCode).toBe(
      'EXCEEDS_MAX_WILLINGNESS'
    );

    // 3. Cannot bid without sufficient purse
    const brokeAi = makeAiContext({ remainingPurseInr: 15_000_000 }); // ₹1.50 Cr < ₹2 Cr
    const brokeDecision = decideAiAction(samplePlayer, brokeAi, {
      currentBidCrores: null,
      currentBidInr: null,
      leadingFranchiseId: null,
      passedFranchiseIds: [],
      nextValidBidCrores: 2.0,
      nextValidBidInr: 20_000_000,
    });
    expect(brokeDecision.action).toBe('PASS');
    expect(brokeDecision.eligibility.reasonCode).toBe('INSUFFICIENT_PURSE');

    // 4. Cannot bid when squad is full
    const fullSquadAi = makeAiContext({
      playersPurchased: config.maxSquadSize,
      remainingSquadSlots: 0,
    });
    const fullDecision = decideAiAction(samplePlayer, fullSquadAi, {
      currentBidCrores: null,
      currentBidInr: null,
      leadingFranchiseId: null,
      passedFranchiseIds: [],
      nextValidBidCrores: 2.0,
      nextValidBidInr: 20_000_000,
    });
    expect(fullDecision.action).toBe('PASS');
    expect(fullDecision.eligibility.reasonCode).toBe('SQUAD_FULL');

    // 5. Cannot bid on overseas player when overseas limit (8) is reached
    const overseasCapAi = makeAiContext({ overseasCount: 8 });
    const osDecision = decideAiAction(
      { ...samplePlayer, isOverseas: true },
      overseasCapAi,
      {
        currentBidCrores: null,
        currentBidInr: null,
        leadingFranchiseId: null,
        passedFranchiseIds: [],
        nextValidBidCrores: 2.0,
        nextValidBidInr: 20_000_000,
      }
    );
    expect(osDecision.action).toBe('PASS');
    expect(osDecision.eligibility.reasonCode).toBe('OVERSEAS_LIMIT');
  });

  it('multiple AI franchises compete, bid with exact increments, stop after sale, and deduct purse accurately', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'HumanLead',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'hard',
      rulesAcknowledged: true,
      initialSetCode: 'A',
    });

    const roomId = created.room.id;
    const humanId = created.participantId;
    const firstPlayer = created.session.currentPlayer!;

    // Human passes so AI franchises compete purely against one another on Lot 1
    const passRes = await passLotInSession(roomId, humanId);
    expect(passRes.ok).toBe(true);

    const bidFranchises = new Set<string>();
    let steps = 0;
    let latestSession = passRes.ok ? passRes.session : created.session;

    while (latestSession.currentPlayer?.status === 'active' && steps < 40) {
      const turn = await processPendingAiTurnInSession(roomId, {
        forceImmediate: true,
        configOverrides: {
          interestThreshold: 0,
          maxWillingnessMultiplier: 2.5,
        },
      });
      expect(turn.ok).toBe(true);
      if (!turn.ok) break;
      latestSession = turn.session;
      if (turn.reason === 'AI_BID' && turn.decision) {
        bidFranchises.add(turn.decision.franchiseId);
      }
      if (!turn.acted && turn.reason === 'NO_PENDING_AI') {
        break;
      }
      steps++;
    }

    // Multiple AI teams bid (unless capped immediately; with 3 AIs and threshold 0 at least 2 bid)
    expect(bidFranchises.size).toBeGreaterThanOrEqual(2);
    expect(latestSession.recentBids.length).toBeGreaterThanOrEqual(2);

    // Verify bid increments strictly obey ₹10L (<1Cr) and ₹25L (>=1Cr)
    const bidsChronological = [...latestSession.recentBids].reverse();
    for (let i = 0; i < bidsChronological.length; i++) {
      const b = bidsChronological[i];
      if (i === 0) {
        expect(b.bidAmount).toBe(firstPlayer.basePrice);
      } else {
        const expected = calculateNextValidBid(
          bidsChronological[i - 1].bidAmount,
          firstPlayer.basePrice
        );
        expect(b.bidAmount).toBe(expected);
      }
    }

    // Lot should auto-resolve to SOLD once all other AIs + human passed, or resolve now
    if (latestSession.currentPlayer?.status === 'active') {
      const resolved = await resolveCurrentLotInSession(roomId);
      expect(resolved.ok).toBe(true);
      if (resolved.ok) latestSession = resolved.session;
    }

    expect(latestSession.currentPlayer?.status).toBe('sold');
    const winningFranchiseId = latestSession.currentPlayer?.winningFranchiseId ?? '';
    const finalPrice = latestSession.currentPlayer?.finalSellingPrice ?? 0;
    expect(winningFranchiseId).toBeTruthy();
    expect(finalPrice).toBeGreaterThan(0);
    expect(winningFranchiseId).not.toBe('csk');

    // AI stops responding after sale
    const postSaleTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(postSaleTurn.ok).toBe(true);
    if (postSaleTurn.ok) {
      expect(postSaleTurn.acted).toBe(false);
      expect(postSaleTurn.reason).toBe('NOT_ACTIVE');
    }

    // Purse deduction is exact and only winning franchise changed
    for (const f of latestSession.franchises) {
      if (f.franchiseId === winningFranchiseId) {
        expect(f.spentInr).toBe(croresToInr(finalPrice));
        expect(f.remainingPurseInr).toBe(1_000_000_000 - croresToInr(finalPrice));
        expect(f.playersPurchased).toBe(1);
      } else {
        expect(f.spentInr).toBe(0);
        expect(f.remainingPurseInr).toBe(1_000_000_000);
        expect(f.playersPurchased).toBe(0);
      }
    }

    // Cannot sell/purchase the same player twice
    const duplicateResolve = await resolveCurrentLotInSession(roomId);
    expect(duplicateResolve.ok).toBe(true);
    if (duplicateResolve.ok) {
      expect(duplicateResolve.resolvedOutcome).toBeUndefined();
      const winnerAfter = duplicateResolve.session.franchises.find(
        (f) => f.franchiseId === winningFranchiseId
      )!;
      expect(winnerAfter.playersPurchased).toBe(1);
      expect(winnerAfter.spentInr).toBe(croresToInr(finalPrice));
    }

    // Activity feed contains persisted AI_CONSIDERING, BID, PASS, and SOLD messages
    const types = new Set(latestSession.activity.map((a) => a.type));
    expect(types.has('LOT_OPEN')).toBe(true);
    expect(types.has('BID')).toBe(true);
    expect(types.has('PASS')).toBe(true);
    expect(types.has('SOLD')).toBe(true);
  });

  it('human and AI bids work together and human bid invalidates stale AI stateVersion', async () => {
    const createReq = new NextRequest(
      'http://localhost:3000/api/single-player/sessions',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: 'HumanBidder',
          franchiseId: 'rcb',
          aiOpponentCount: 3,
          difficulty: 'hard',
          rulesAcknowledged: true,
          initialSetCode: 'A',
        }),
      }
    );
    const createRes = await createSpSessionRoute(createReq);
    expect(createRes.status).toBe(201);
    const created = await createRes.json();
    const code: string = created.room.code;
    const cookie = createRes.cookies.get(getRoomCookieName(code))!;
    const cookieHeader = `${getRoomCookieName(code)}=${cookie.value}`;

    const initialVersion: number = created.session.stateVersion;
    const basePrice: number = created.session.currentPlayer.basePrice;

    // Human bids while AI turn was scheduled at `initialVersion`
    const humanBidRes = await spBidRoute(
      new NextRequest(`http://localhost:3000/api/single-player/${code}/bid`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: cookieHeader,
        },
        body: JSON.stringify({ expectedAmount: basePrice }),
      }),
      { params: Promise.resolve({ code }) }
    );
    expect(humanBidRes.status).toBe(200);
    const humanBidJson = await humanBidRes.json();
    expect(humanBidJson.auction.leadingFranchiseId).toBe('rcb');
    expect(humanBidJson.session.stateVersion).toBe(initialVersion + 1);

    // Outdated pending AI tick carrying `initialVersion` is rejected as STALE_STATE
    const staleTickRes = await spAiTickRoute(
      new NextRequest(
        `http://localhost:3000/api/single-player/${code}/ai-tick`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Cookie: cookieHeader,
          },
          body: JSON.stringify({ expectedStateVersion: initialVersion }),
        }
      ),
      { params: Promise.resolve({ code }) }
    );
    expect(staleTickRes.status).toBe(200);
    const staleJson = await staleTickRes.json();
    expect(staleJson.acted).toBe(false);
    expect(staleJson.reason).toBe('STALE_STATE');
    expect(staleJson.auction.leadingFranchiseId).toBe('rcb');
  });

  it('prevents corruption under concurrent AI + human bids and pauses AI cleanly', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'ConcurrentHuman',
      franchiseId: 'kkr',
      aiOpponentCount: 5,
      difficulty: 'hard',
      rulesAcknowledged: true,
    });
    const roomId = created.room.id;
    const humanId = created.participantId;
    const basePrice = created.session.currentPlayer!.basePrice;

    // Concurrent race: human opening bid + 2 immediate AI turns at the same time
    await Promise.all([
      placeBidInSession(roomId, humanId, basePrice),
      processPendingAiTurnInSession(roomId, {
        forceImmediate: true,
        configOverrides: { interestThreshold: 0 },
      }),
      processPendingAiTurnInSession(roomId, {
        forceImmediate: true,
        configOverrides: { interestThreshold: 0 },
      }),
    ]);

    const afterRace = (await getAuctionSessionByRoomId(roomId))!;
    // Sequences in lot must be strictly contiguous 1..N without duplicates
    const seqs = afterRace.recentBids
      .map((b) => b.sequenceInLot)
      .sort((a, b) => a - b);
    expect(seqs).toEqual(seqs.map((_, idx) => idx + 1));

    // Pause stops AI from acting
    const paused = await setPausedInSession(roomId, humanId, true);
    expect(paused.ok).toBe(true);
    const aiWhilePaused = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(aiWhilePaused.ok).toBe(true);
    if (aiWhilePaused.ok) {
      expect(aiWhilePaused.acted).toBe(false);
      expect(aiWhilePaused.reason).toBe('NOT_ACTIVE');
    }
  });

  it('handles AI evaluation failure gracefully by passing safely without freezing the auction', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'ResilientHuman',
      franchiseId: 'gt',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
    });
    const roomId = created.room.id;
    const pendingAiBefore = created.session.aiPendingFranchiseId!;
    expect(pendingAiBefore).toBeTruthy();

    const failedTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
      injectEvaluationFailureForTest: () => {
        throw new Error('Simulated AI evaluation crash');
      },
    });

    expect(failedTurn.ok).toBe(true);
    if (failedTurn.ok) {
      expect(failedTurn.acted).toBe(true);
      expect(failedTurn.session.passedFranchiseIds).toContain(pendingAiBefore);
      expect(failedTurn.session.aiPendingFranchiseId).not.toBe(
        pendingAiBefore
      );
    }

    // Next AI can continue immediately without any freeze
    const nextTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(nextTurn.ok).toBe(true);
  });

  it('prevents AI from bidding when purse cannot afford next bid in DB session', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'BudgetCheckHuman',
      franchiseId: 'dc',
      aiOpponentCount: 1,
      difficulty: 'hard',
      rulesAcknowledged: true,
    });
    const roomId = created.room.id;
    const aiState = created.session.franchises.find((f) => f.isAi)!;

    // Lower AI purse in DB to ₹10 L (0.10 Cr), below any player's ₹50 L..₹2 Cr base price
    await db
      .update(auctionFranchiseStates)
      .set({
        remainingPurse: '0.10',
        remainingPurseInr: 1_000_000,
        spentInr: 999_000_000,
      })
      .where(eq(auctionFranchiseStates.id, aiState.id));

    const turn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
      configOverrides: { interestThreshold: 0 },
    });
    expect(turn.ok).toBe(true);
    if (turn.ok) {
      expect(turn.reason).toBe('AI_PASS');
      expect(turn.session.passedFranchiseIds).toContain(aiState.franchiseId);
      expect(turn.session.leadingFranchiseId).toBeNull();
    }
  });

  it('runs multi-lot simulations across 1, 3, 5, and 9 AI opponents while keeping sessions isolated', async () => {
    const counts = [1, 3, 5, 9] as const;
    const sessionIds: string[] = [];

    for (const aiCount of counts) {
      const created = await createSinglePlayerSession({
        playerName: `SimHost${aiCount}`,
        franchiseId: 'srh',
        aiOpponentCount: aiCount,
        difficulty: aiCount === 1 ? 'easy' : aiCount === 9 ? 'hard' : 'medium',
        rulesAcknowledged: true,
        initialSetCode: 'P', // 10 players in Set P
      });
      const roomId = created.room.id;
      sessionIds.push(created.session.id);

      // Simulate 3 full lots per session
      for (let lotIdx = 0; lotIdx < 3; lotIdx++) {
        let session = (await getAuctionSessionByRoomId(roomId))!;
        if (lotIdx === 0) {
          // Human participates in Lot 1
          const bidRes = await placeBidInSession(
            roomId,
            created.participantId,
            session.currentPlayer!.basePrice
          );
          expect(bidRes.ok).toBe(true);
        } else {
          await passLotInSession(roomId, created.participantId);
        }

        for (let guard = 0; guard < 30; guard++) {
          const res = await processPendingAiTurnInSession(roomId, {
            forceImmediate: true,
            configOverrides: { interestThreshold: 15 },
          });
          expect(res.ok).toBe(true);
          if (!res.ok) break;
          session = res.session;
          if (
            session.currentPlayer?.status !== 'active' ||
            (!res.acted && res.reason === 'NO_PENDING_AI')
          ) {
            break;
          }
        }

        if (session.currentPlayer?.status === 'active') {
          const resolved = await resolveCurrentLotInSession(roomId);
          expect(resolved.ok).toBe(true);
          if (resolved.ok) session = resolved.session;
        }

        // Verify invariants after every lot
        const totalPurseInr = session.franchises.reduce(
          (acc, f) => acc + f.remainingPurseInr + f.spentInr,
          0
        );
        expect(totalPurseInr).toBe((1 + aiCount) * 1_000_000_000);
        for (const f of session.franchises) {
          expect(f.remainingPurseInr).toBeGreaterThanOrEqual(0);
          expect(f.playersPurchased).toBeLessThanOrEqual(session.maxSquadSize);
        }

        const adv = await advanceNextPlayerInSession(
          roomId,
          created.participantId
        );
        expect(adv.ok).toBe(true);
      }

      // Check session has no duplicate player assignments
      const finalSnap = (await getAuctionSessionByRoomId(roomId))!;
      const soldPlayerIds = finalSnap.players
        .filter((p) => p.status === 'sold')
        .map((p) => p.playerId);
      expect(new Set(soldPlayerIds).size).toBe(soldPlayerIds.length);
    }

    // Verify all 4 simulated sessions remain isolated from each other
    expect(new Set(sessionIds).size).toBe(4);
    const [sessionRowCount] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.id, sessionIds[0]));
    expect(sessionRowCount.gameMode).toBe('single_player');
    const allCatalogPlayers = await db.select().from(players);
    expect(allCatalogPlayers.length).toBe(300);
  }, 30_000);

  it('keeps multiplayer rooms and auctions completely unaffected', async () => {
    const host = await createRoom({
      hostName: 'MpHost',
      roomName: 'Multiplayer Regression Check',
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
      displayName: 'MpGuest',
      franchiseId: 'csk',
    });

    await acknowledgeRules(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest.participantId, true);
    await selectFranchise(host.room.id, guest.participantId, 'csk');
    await toggleReady(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, guest.participantId, true);

    await startAuction(host.room.id, host.participantId);
    const mpSession = (await getAuctionSessionByRoomId(host.room.id))!;
    expect(mpSession.gameMode).toBe('multiplayer');
    expect(mpSession.aiPendingFranchiseId).toBeNull();
    expect(mpSession.nextAiActionAt).toBeNull();

    // Multiplayer bid still works identically and never schedules AI
    const mpBid = await placeBidInSession(
      host.room.id,
      host.participantId,
      mpSession.currentPlayer!.basePrice
    );
    expect(mpBid.ok).toBe(true);
    if (mpBid.ok) {
      expect(mpBid.session.nextAiActionAt).toBeNull();
      expect(mpBid.session.aiPendingFranchiseId).toBeNull();
    }

    // AI engine processes multiplayer but returns NO_PENDING_AI when no AI opponents
    const aiOnMp = await processPendingAiTurnInSession(host.room.id, {
      forceImmediate: true,
    });
    expect(aiOnMp.ok).toBe(true);
    if (aiOnMp.ok) {
      expect(aiOnMp.acted).toBe(false);
      expect(aiOnMp.reason).toBe('NO_PENDING_AI');
      expect(aiOnMp.session.nextAiActionAt).toBeNull();
    }
  });
});
