import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { setupTestDatabase } from './helpers/test-db';
import type { AppDatabase } from '@/db';
import { auctionSessions } from '@/db/schema';
import { AuctionEngineManager } from '@/lib/realtime/auction-engine';
import type { AuctionStateSnapshot } from '@/lib/realtime/auction-types';
import {
  acknowledgeRules,
  createRoom,
  joinRoom,
  startAuction,
  toggleReady,
} from '@/lib/services/room-service';
import {
  completePoolIntroCountdownInSession,
  enterSetInSession,
  getAuctionSessionByRoomId,
  passLotInSession,
  placeBidInSession,
  startPoolIntroCountdownInSession,
} from '@/lib/services/auction-service';
import { createSinglePlayerSession } from '@/lib/services/single-player-service';
import { processPendingAiTurnInSession } from '@/lib/services/ai-auction-service';

const mockState = vi.hoisted(() => ({
  emitImpl: null as
    | null
    | ((
        roomId: string,
        event: string,
        payload: Record<string, unknown>
      ) => Promise<void> | void),
  calls: [] as Array<{
    roomId: string;
    event: string;
    payload: Record<string, unknown>;
  }>,
}));

vi.mock('@/lib/realtime/internal-emit', () => ({
  emitInternalRoomEvent: vi.fn(
    async (
      roomId: string,
      event: string,
      payload: Record<string, unknown>
    ) => {
      mockState.calls.push({ roomId, event, payload });
      if (mockState.emitImpl) {
        await mockState.emitImpl(roomId, event, payload);
      }
    }
  ),
}));

function assertMappedAuctionSnapshot(
  payload: Record<string, unknown>
): AuctionStateSnapshot {
  expect(payload).toHaveProperty('auction');
  const auction = payload.auction as Record<string, unknown>;
  expect(typeof auction.roomId).toBe('string');
  expect(typeof auction.timerDuration).toBe('number');
  expect(typeof auction.remainingSeconds).toBe('number');
  expect(typeof auction.hammerStage).toBe('number');
  expect(typeof auction.currentPlayerIndex).toBe('number');
  expect(typeof auction.currentPlayerId).toBe('string');
  expect(Array.isArray(auction.franchises)).toBe(true);
  expect(Array.isArray(auction.players)).toBe(true);
  // Ensure we emitted AuctionStateSnapshot, not raw PublicAuctionSessionSnapshot
  expect(auction).not.toHaveProperty('auctionTimerDuration');
  expect(auction).not.toHaveProperty('currentLotSequence');
  expect(auction).not.toHaveProperty('recentBids');
  return auction as unknown as AuctionStateSnapshot;
}

describe('Phase 14 — Authoritative Timer Consistency & Post-Commit AI Broadcasts', () => {
  let db: AppDatabase;
  let cleanupDb: () => Promise<void>;
  const engines: AuctionEngineManager[] = [];

  function createEngine(
    callbacks?: ConstructorParameters<typeof AuctionEngineManager>[0]
  ) {
    const engine = new AuctionEngineManager(callbacks);
    engines.push(engine);
    return engine;
  }

  beforeEach(async () => {
    mockState.calls = [];
    mockState.emitImpl = null;
    const setup = await setupTestDatabase();
    db = setup.db;
    cleanupDb = setup.cleanup;
  });

  afterEach(async () => {
    for (const engine of engines.splice(0)) {
      engine.disposeAll();
    }
    vi.restoreAllMocks();
    await cleanupDb();
  });

  async function createStartedMultiplayerRoom(participantCount: 2 | 3 = 2) {
    const host = await createRoom({
      hostName: 'TimerHost',
      roomName: 'Phase 14 Timer Room',
      maxParticipants: 4,
      purse: 100,
      minSquad: 15,
      maxSquad: 25,
      timerSeconds: 20,
      bidIncrement: 0.1,
      franchiseId: 'rcb',
    });
    const guest1 = await joinRoom({
      code: host.room.code,
      displayName: 'TimerGuest1',
      franchiseId: 'mi',
    });

    await acknowledgeRules(host.room.id, host.participantId, true);
    await toggleReady(host.room.id, host.participantId, true);
    await acknowledgeRules(host.room.id, guest1.participantId, true);
    await toggleReady(host.room.id, guest1.participantId, true);

    let guest2: Awaited<ReturnType<typeof joinRoom>> | undefined;
    if (participantCount === 3) {
      guest2 = await joinRoom({
        code: host.room.code,
        displayName: 'TimerGuest2',
        franchiseId: 'csk',
      });
      await acknowledgeRules(host.room.id, guest2.participantId, true);
      await toggleReady(host.room.id, guest2.participantId, true);
    }

    const startedRoom = await startAuction(host.room.id, host.participantId, {
      initialSetCode: 'A',
      requirePoolIntro: false,
    });
    expect(startedRoom.id).toBe(host.room.id);
    const session = await getAuctionSessionByRoomId(host.room.id);
    expect(session).not.toBeNull();
    return {
      host,
      guest1,
      guest2,
      room: startedRoom,
      session: session!,
    };
  }

  it('IBW-004: populates non-null timerExpiresAt in multiplayer for enterSetInSession and completePoolIntroCountdownInSession and aligns with AuctionEngineManager', async () => {
    const { host, room, session } = await createStartedMultiplayerRoom(2);
    const engine = createEngine();
    engine.ensureRoomAuction(room, session);

    // 1. enterSetInSession with requirePoolIntro: false
    const enteredLive = await enterSetInSession(
      host.room.id,
      host.participantId,
      'B',
      { requirePoolIntro: false }
    );
    expect(enteredLive.ok).toBe(true);
    if (!enteredLive.ok) return;

    expect(enteredLive.session.timerExpiresAt).toBeTruthy();
    const [dbAfterEnterLive] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(dbAfterEnterLive.timerExpiresAt).not.toBeNull();
    const liveDeltaMs =
      dbAfterEnterLive.timerExpiresAt!.getTime() - Date.now();
    expect(liveDeltaMs).toBeGreaterThan(15_000);
    expect(liveDeltaMs).toBeLessThanOrEqual(21_000);

    const syncedLive = await engine.syncFromDatabase(host.room.id, {
      session: enteredLive.session,
    });
    expect(syncedLive).not.toBeNull();
    expect(syncedLive!.auction.timerExpiresAt).toBe(
      dbAfterEnterLive.timerExpiresAt!.toISOString()
    );
    expect(syncedLive!.auction.remainingSeconds).toBe(20);

    // 2. enterSetInSession with requirePoolIntro: true -> briefing -> countdown -> complete
    const enteredIntro = await enterSetInSession(
      host.room.id,
      host.participantId,
      'C',
      { requirePoolIntro: true }
    );
    expect(enteredIntro.ok).toBe(true);
    if (!enteredIntro.ok) return;

    expect(enteredIntro.session.introPhase).toBe('briefing');
    expect(enteredIntro.session.timerExpiresAt).toBeNull();
    const [dbAfterBriefing] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(dbAfterBriefing.timerExpiresAt).toBeNull();

    const startedCountdown = await startPoolIntroCountdownInSession(
      host.room.id,
      host.participantId
    );
    expect(startedCountdown.ok).toBe(true);
    if (!startedCountdown.ok) return;
    expect(startedCountdown.session.introPhase).toBe('countdown');
    expect(startedCountdown.session.timerExpiresAt).toBeNull();

    const completedIntro = await completePoolIntroCountdownInSession(
      host.room.id,
      { forceComplete: true }
    );
    expect(completedIntro.ok).toBe(true);
    if (!completedIntro.ok) return;
    expect(completedIntro.session.introPhase).toBe('none');
    expect(completedIntro.session.timerExpiresAt).toBeTruthy();

    const [dbAfterIntroComplete] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(dbAfterIntroComplete.timerExpiresAt).not.toBeNull();
    const postIntroDeltaMs =
      dbAfterIntroComplete.timerExpiresAt!.getTime() - Date.now();
    expect(postIntroDeltaMs).toBeGreaterThan(15_000);
    expect(postIntroDeltaMs).toBeLessThanOrEqual(21_000);

    const syncedAfterIntro = await engine.syncFromDatabase(host.room.id, {
      session: completedIntro.session,
    });
    expect(syncedAfterIntro).not.toBeNull();
    expect(syncedAfterIntro!.auction.timerExpiresAt).toBe(
      dbAfterIntroComplete.timerExpiresAt!.toISOString()
    );
    expect(syncedAfterIntro!.auction.remainingSeconds).toBe(20);
  });

  it('IBW-005: rejects multiplayer bids after timerExpiresAt with TIMER_EXPIRED and accepts valid future bids', async () => {
    const { host, guest1 } = await createStartedMultiplayerRoom(2);

    // Expire the authoritative DB timer
    const pastExpiresAt = new Date(Date.now() - 250);
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: pastExpiresAt })
      .where(eq(auctionSessions.roomId, host.room.id));

    const expiredBid = await placeBidInSession(
      host.room.id,
      guest1.participantId
    );
    expect(expiredBid.ok).toBe(false);
    if (!expiredBid.ok) {
      expect(expiredBid.code).toBe('TIMER_EXPIRED');
    }

    // Restore a future authoritative DB timer
    const futureExpiresAt = new Date(Date.now() + 15_000);
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: futureExpiresAt })
      .where(eq(auctionSessions.roomId, host.room.id));

    const validBid = await placeBidInSession(
      host.room.id,
      guest1.participantId
    );
    expect(validBid.ok).toBe(true);
    if (validBid.ok) {
      expect(validBid.session.leadingFranchiseId).toBe('mi');
    }
  });

  it('IBW-006: resets remainingSeconds and hammerStage on DB-backed resume and emits exactly once in both DB and in-memory fallback branches', async () => {
    const { host, room, session } = await createStartedMultiplayerRoom(2);
    const broadcasts: AuctionStateSnapshot[] = [];
    const engine = createEngine({
      onStateBroadcast: (_roomId, state) => {
        broadcasts.push(structuredClone(state));
      },
    });
    const initialized = engine.ensureRoomAuction(room, session);

    // Simulate a late countdown state just before host pauses
    initialized.remainingSeconds = 2;
    initialized.hammerStage = 2;

    const pauseRes = await engine.setPaused(
      host.room.id,
      host.participantId,
      true
    );
    expect(pauseRes.ok).toBe(true);
    expect(broadcasts).toHaveLength(1);
    expect(broadcasts[0].status).toBe('PAUSED');
    expect(broadcasts[0].remainingSeconds).toBe(2);
    expect(broadcasts[0].hammerStage).toBe(2);

    broadcasts.length = 0;
    const resumeRes = await engine.setPaused(
      host.room.id,
      host.participantId,
      false
    );
    expect(resumeRes.ok).toBe(true);
    if (!resumeRes.ok) return;

    const [dbAfterResume] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(dbAfterResume.timerExpiresAt).not.toBeNull();
    expect(resumeRes.auction.status).toBe('ACTIVE');
    expect(resumeRes.auction.remainingSeconds).toBe(20);
    expect(resumeRes.auction.hammerStage).toBe(0);
    expect(resumeRes.auction.timerExpiresAt).toBe(
      dbAfterResume.timerExpiresAt!.toISOString()
    );
    expect(broadcasts).toHaveLength(1);
    expect(broadcasts[0].remainingSeconds).toBe(20);
    expect(broadcasts[0].hammerStage).toBe(0);

    // Pure in-memory fallback branch (no DB session) emits exactly once per transition
    const memBroadcasts: AuctionStateSnapshot[] = [];
    const memEngine = createEngine({
      onStateBroadcast: (_roomId, state) => {
        memBroadcasts.push(structuredClone(state));
      },
    });
    const memRoom = { ...room, id: `${room.id}-mem` };
    memEngine.ensureRoomAuction(memRoom, null);

    const memPause = await memEngine.setPaused(
      memRoom.id,
      host.participantId,
      true
    );
    expect(memPause.ok).toBe(true);
    expect(memBroadcasts).toHaveLength(1);
    expect(memBroadcasts[0].status).toBe('PAUSED');

    const memResume = await memEngine.setPaused(
      memRoom.id,
      host.participantId,
      false
    );
    expect(memResume.ok).toBe(true);
    expect(memBroadcasts).toHaveLength(2);
    expect(memBroadcasts[1].status).toBe('ACTIVE');
  });

  it('IBW-007: preserves timerExpiresAt when rivals remain on pass and clears it to null when the final rival resolves the lot', async () => {
    const { host, guest1, guest2, room, session } =
      await createStartedMultiplayerRoom(3);
    const engine = createEngine();
    engine.ensureRoomAuction(room, session);

    // Fix timerExpiresAt to a known timestamp 12s in the future so any reset to +20s is unmistakable
    const fixedExpiry = new Date(Date.now() + 12_000);
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: fixedExpiry })
      .where(eq(auctionSessions.roomId, host.room.id));

    const refreshedBeforePass = await getAuctionSessionByRoomId(host.room.id);
    await engine.syncFromDatabase(host.room.id, {
      session: refreshedBeforePass!,
    });
    const remainingBeforePass = engine.getState(host.room.id)!.remainingSeconds;

    // 1. First pass via passLotInSession (2 rivals remain)
    const pass1 = await passLotInSession(host.room.id, host.participantId);
    expect(pass1.ok).toBe(true);
    if (!pass1.ok) return;
    expect(pass1.resolvedOutcome).toBeUndefined();

    const [dbAfterPass1] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(dbAfterPass1.timerExpiresAt?.toISOString()).toBe(
      fixedExpiry.toISOString()
    );

    // 2. Second pass via AuctionEngineManager.passLot (1 rival remains)
    const pass2 = await engine.passLot(host.room.id, guest1.participantId);
    expect(pass2.ok).toBe(true);
    if (!pass2.ok) return;

    const [dbAfterPass2] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(dbAfterPass2.timerExpiresAt?.toISOString()).toBe(
      fixedExpiry.toISOString()
    );
    expect(pass2.auction.timerExpiresAt).toBe(fixedExpiry.toISOString());
    expect(pass2.auction.remainingSeconds).toBeLessThanOrEqual(
      remainingBeforePass
    );
    expect(pass2.auction.remainingSeconds).toBeLessThan(20);

    // 3. Final pass resolves lot UNSOLD and clears timerExpiresAt to null
    const pass3 = await engine.passLot(host.room.id, guest2!.participantId);
    expect(pass3.ok).toBe(true);
    if (!pass3.ok) return;

    const [dbAfterPass3] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, host.room.id));
    expect(dbAfterPass3.timerExpiresAt).toBeNull();
    expect(pass3.auction.status).toBe('UNSOLD');
    expect(pass3.auction.timerExpiresAt).toBeNull();
  });

  it('IBW-008: emits mapped AuctionStateSnapshot only after DB commit for AI bid, pass, timer expiry, and fallback pass, and skips non-acted turns', async () => {
    const created = await createSinglePlayerSession({
      playerName: 'EmitHuman',
      franchiseId: 'csk',
      aiOpponentCount: 3,
      difficulty: 'medium',
      rulesAcknowledged: true,
      initialSetCode: 'A',
    });
    const roomId = created.room.id;

    let activeTransactions = 0;
    const origTransaction = db.transaction.bind(db);
    vi.spyOn(db, 'transaction').mockImplementation(((fn, config) => {
      activeTransactions++;
      return origTransaction(fn, config).finally(() => {
        activeTransactions--;
      });
    }) as typeof db.transaction);

    const observedDuringEmit: Array<{
      activeTxAtEmit: number;
      dbStateVersion: number;
      dbStatus: string;
      dbCurrentBid: string | null;
      dbPassedCount: number;
      dbTimerExpiresAt: Date | null;
    }> = [];

    mockState.emitImpl = async (emittedRoomId) => {
      const [row] = await db
        .select()
        .from(auctionSessions)
        .where(eq(auctionSessions.roomId, emittedRoomId));
      observedDuringEmit.push({
        activeTxAtEmit: activeTransactions,
        dbStateVersion: row.stateVersion,
        dbStatus: row.status,
        dbCurrentBid: row.currentBid,
        dbPassedCount: (row.passedFranchiseIds ?? []).length,
        dbTimerExpiresAt: row.timerExpiresAt,
      });
    };

    // 1. TOO_EARLY -> no emit
    await db
      .update(auctionSessions)
      .set({ nextAiActionAt: new Date(Date.now() + 30_000) })
      .where(eq(auctionSessions.roomId, roomId));
    const tooEarly = await processPendingAiTurnInSession(roomId, {
      skipSnapshotWhenTooEarly: true,
    });
    expect(tooEarly.ok && !tooEarly.acted && tooEarly.reason === 'TOO_EARLY').toBe(
      true
    );
    expect(mockState.calls).toHaveLength(0);

    // 2. STALE_STATE -> no emit
    const stale = await processPendingAiTurnInSession(roomId, {
      expectedStateVersion: 9999,
      forceImmediate: true,
    });
    expect(stale.ok && !stale.acted && stale.reason === 'STALE_STATE').toBe(true);
    expect(mockState.calls).toHaveLength(0);

    // 3. AI_BID -> emitted post-commit with mapped AuctionStateSnapshot
    const bidTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
      configOverrides: {
        interestThreshold: 0,
        maxWillingnessMultiplier: 3,
      },
    });
    expect(bidTurn.ok && bidTurn.acted && bidTurn.reason === 'AI_BID').toBe(true);
    expect(mockState.calls).toHaveLength(1);
    const bidPayload = assertMappedAuctionSnapshot(mockState.calls[0].payload);
    expect(observedDuringEmit[0].activeTxAtEmit).toBe(0);
    expect(observedDuringEmit[0].dbCurrentBid).not.toBeNull();
    expect(bidPayload.stateVersion).toBe(observedDuringEmit[0].dbStateVersion);
    expect(bidPayload.currentBid).toBe(Number(observedDuringEmit[0].dbCurrentBid));

    // 4. AI_PASS -> emitted post-commit with mapped AuctionStateSnapshot
    mockState.calls = [];
    observedDuringEmit.length = 0;
    const passTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
      configOverrides: {
        interestThreshold: 1000,
        maxWillingnessMultiplier: 0.1,
      },
    });
    expect(passTurn.ok && passTurn.acted && passTurn.reason === 'AI_PASS').toBe(
      true
    );
    expect(mockState.calls).toHaveLength(1);
    const passPayload = assertMappedAuctionSnapshot(mockState.calls[0].payload);
    expect(observedDuringEmit[0].activeTxAtEmit).toBe(0);
    expect(observedDuringEmit[0].dbPassedCount).toBe(1);
    expect(passPayload.stateVersion).toBe(observedDuringEmit[0].dbStateVersion);
    expect(passPayload.passedFranchiseIds).toHaveLength(1);

    // 5. Safe-pass recovery fallback -> emitted post-commit with mapped AuctionStateSnapshot
    mockState.calls = [];
    observedDuringEmit.length = 0;
    const fallbackTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
      injectEvaluationFailureForTest: () => {
        throw new Error('simulated phase14 AI evaluation failure');
      },
    });
    expect(
      fallbackTurn.ok &&
        fallbackTurn.acted &&
        fallbackTurn.reason === 'AI_PASS'
    ).toBe(true);
    expect(mockState.calls).toHaveLength(1);
    const fallbackPayload = assertMappedAuctionSnapshot(
      mockState.calls[0].payload
    );
    expect(observedDuringEmit[0].activeTxAtEmit).toBe(0);
    expect(observedDuringEmit[0].dbPassedCount).toBe(2);
    expect(fallbackPayload.stateVersion).toBe(
      observedDuringEmit[0].dbStateVersion
    );

    // 6. Emit failure must be non-fatal and must not roll back the committed turn
    mockState.calls = [];
    observedDuringEmit.length = 0;
    mockState.emitImpl = async () => {
      throw new Error('simulated socket server unreachable');
    };
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    // Trigger timer-expiry resolution (LOT_RESOLVED) with failing emit
    await db
      .update(auctionSessions)
      .set({ timerExpiresAt: new Date(Date.now() - 1000) })
      .where(eq(auctionSessions.roomId, roomId));
    const expiryTurn = await processPendingAiTurnInSession(roomId);
    expect(
      expiryTurn.ok &&
        expiryTurn.acted &&
        expiryTurn.reason === 'LOT_RESOLVED'
    ).toBe(true);
    expect(mockState.calls).toHaveLength(1);
    const expiryPayload = assertMappedAuctionSnapshot(
      mockState.calls[0].payload
    );
    expect(expiryPayload.status).toBe('SOLD');
    expect(expiryPayload.timerExpiresAt).toBeNull();
    expect(activeTransactions).toBe(0);
    expect(warnSpy).toHaveBeenCalled();

    const [dbAfterExpiry] = await db
      .select()
      .from(auctionSessions)
      .where(eq(auctionSessions.roomId, roomId));
    expect(dbAfterExpiry.timerExpiresAt).toBeNull();

    // 7. NOT_ACTIVE (post-resolution) -> no emit
    mockState.calls = [];
    const notActiveTurn = await processPendingAiTurnInSession(roomId, {
      forceImmediate: true,
    });
    expect(
      notActiveTurn.ok &&
        !notActiveTurn.acted &&
        notActiveTurn.reason === 'NOT_ACTIVE'
    ).toBe(true);
    expect(mockState.calls).toHaveLength(0);

    // 8. NO_PENDING_AI (active lot with zero active AI franchises) -> no emit
    const mpRoom = await createStartedMultiplayerRoom(2);
    mockState.calls = [];
    const noAiTurn = await processPendingAiTurnInSession(mpRoom.host.room.id, {
      forceImmediate: true,
    });
    expect(
      noAiTurn.ok && !noAiTurn.acted && noAiTurn.reason === 'NO_PENDING_AI'
    ).toBe(true);
    expect(mockState.calls).toHaveLength(0);
  });
});
